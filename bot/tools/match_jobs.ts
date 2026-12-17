import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { COMPOSITE_THRESHOLD, scoreListing, significantTokens } from "../lib/fit.js";
import { profileGates } from "../lib/screen.js";
import { fetchListings, type Listing } from "../lib/listings.js";
import { keepLive } from "../lib/verify.js";
import { loadProfile, saveMatches, SIGN_IN_REASON, signedInUser } from "../lib/records.js";
import type { ScoredJob } from "../lib/store.js";

function selectListings(listings: Listing[], query: string): Listing[] {
  const tokens = significantTokens(query).filter((token) => token.length >= 3);
  if (tokens.length === 0) return [];
  return listings
    .map((listing) => {
      const title = listing.title.toLowerCase();
      const category = `${listing.category} ${listing.tags.join(" ")}`.toLowerCase();
      const description = listing.description.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (title.includes(token)) score += 3;
        else if (category.includes(token)) score += 2;
        else if (description.includes(token)) score += 1;
      }
      return { listing, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 30)
    .map((entry) => entry.listing);
}

export default defineTool({
  description: prompt`
    Search the public job feeds and the source catalog, then score them against the saved profile.
    Open each posting's source page. Return a job only when that page is still active, the posting is under 45 days old when a date is shown, and the fit composite is at least 70.
    Draft materials only for jobs in matches. closest lists strong misses for explanation only.
  `,
  effect: "write",
  inputSchema: z.object({
    query: z.string().min(2).max(80).optional(),
  }),
  dryRunResult: () => ({ ready: true, matches: [], dryRun: true }),
  async execute(input, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) return { ready: false, reason: SIGN_IN_REASON };
    const profile = await loadProfile(ctx.host.kv, userId);
    if (profile === undefined) {
      return {
        ready: false,
        reason: "No profile is saved. Finish the interview first.",
      };
    }
    if (profile.resumeText.trim().length < 40) {
      return {
        ready: false,
        reason: "The interview is saved, and the resume is still missing. Ask for the resume before searching.",
      };
    }
    const query = input.query?.trim() || profile.headline;
    let listings: Listing[];
    let feedNotes: string[] = [];
    try {
      const feed = await fetchListings(query, { location: profile.location });
      listings = feed.listings;
      feedNotes = feed.errors;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Job feed request failed.";
      return { ready: true, query, matches: [], feedError: message };
    }
    const ranked = selectListings(listings, query);
    const selected = ranked.length > 0 ? ranked : listings.slice(0, 30);
    const scored = selected.map((listing) => {
      const job = scoreListing(profile, listing);
      const extra = profileGates(profile, listing);
      return { ...job, gates: [...job.gates, ...extra], passed: job.passed && extra.length === 0 };
    });
    const passed = scored
      .filter((job) => job.passed)
      .sort((left, right) => right.breakdown.composite - left.breakdown.composite);
    const byId = new Map(selected.map((listing) => [listing.id, listing]));
    const matches = await keepLive(
      passed.flatMap((job) => {
        const listing = byId.get(job.id);
        return listing === undefined ? [] : [{ listing, job }];
      }),
      5,
    );
    const closest = scored
      .filter((job) => !job.passed)
      .sort((left, right) => right.breakdown.composite - left.breakdown.composite)
      .slice(0, 3)
      .map((job) => ({
        id: job.id,
        title: job.title,
        company: job.company,
        url: job.url,
        composite: job.breakdown.composite,
        gates: job.gates,
      }));
    const snapshot = {
      fetchedAt: new Date().toISOString(),
      query,
      jobs: matches,
    };
    await saveMatches(ctx.host.kv, userId, snapshot);
    return {
      ready: true,
      query,
      scanned: listings.length,
      considered: selected.length,
      threshold: COMPOSITE_THRESHOLD,
      sourceCheck:
        "Each match was opened on its source page. Closed pages, expired deadlines, and postings older than 45 days were left out.",
      ...(feedNotes.length > 0 ? { feedNotes } : {}),
      ...(matches.length === 0 && passed.length > 0
        ? { heldBack: "Some jobs cleared the fit bar, then the source page was closed, stale, or could not be opened." }
        : {}),
      rubric:
        "Composite weights transferable-skill coverage 35%, cross-functional overlap 10%, seniority 15%, recency 10%, domain 10%, and interest congruence 20%. Coverage compares skill families in the resume and interview with the posting, not identical wording. A posting is held back when that coverage is under 25%, the composite is under 70, the title level is more than a year above the paid years, or the posted starting pay is above the ceiling for those years. interviewProbability is a logistic transform centered at 0.50 when the composite is 70.",
      hollandCode: profile.code,
      ...(matches.length > 0 ? { resumeText: profile.resumeText } : {}),
      matches: matches.map(presentMatch),
      closest,
    };
  },
});

function presentMatch(job: ScoredJob) {
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    url: job.url,
    category: job.category,
    location: job.location,
    salary: job.salary,
    publishedAt: job.publishedAt,
    description: job.description,
    coverLetterNeeded: job.coverLetterNeeded,
    source: job.source,
    breakdown: job.breakdown,
  };
}
