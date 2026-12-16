import { scoreListing } from "./fit.js";
import { fetchListings, type Listing } from "./listings.js";
import { profileGates } from "./screen.js";
import type { Profile, ScoredJob, SearchPlan } from "./store.js";
import { keepLive } from "./verify.js";

export type ScanRecommendation = {
  id: string;
  employer: string;
  title: string;
  field: string;
  searchTitle: string;
  applicationUrl: string;
  source: string;
  publishedAt: string;
  salary: string;
  location: string;
  composite: number;
  interviewProbability: number;
  breakdown: ScoredJob["breakdown"];
  hollandCode: string;
  approveLine: string;
};

export type ProviderLog = {
  provider: string;
  status: "ran" | "unavailable" | "zero";
  count: number;
  reason: string;
};

type Candidate = {
  listing: Listing;
  job: ScoredJob;
  field: string;
  searchTitle: string;
};

export async function runProfileScan(input: {
  profile: Profile;
  plan: SearchPlan;
  reportedIds: string[];
}): Promise<{ recommendations: ScanRecommendation[]; notify: boolean; log: ProviderLog[]; considered: number }> {
  const targets = input.plan.targets.flatMap((target) => target.titles.slice(0, 4).map((title) => ({ field: target.field, title }))).slice(0, 8);
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  const log: ProviderLog[] = [];
  for (const target of targets) {
    try {
      const feed = await fetchListings(target.title, { location: input.profile.location });
      let added = 0;
      for (const listing of feed.listings) {
        if (seen.has(listing.id)) continue;
        seen.add(listing.id);
        const scored = scoreListing(input.profile, listing);
        const extra = profileGates(input.profile, listing);
        if (!scored.passed || extra.length > 0) continue;
        candidates.push({ listing, job: scored, field: target.field, searchTitle: target.title });
        added += 1;
      }
      log.push({
        provider: target.title,
        status: added > 0 ? "ran" : "zero",
        count: added,
        reason: feed.errors[0] ?? "",
      });
    } catch (error) {
      log.push({
        provider: target.title,
        status: "unavailable",
        count: 0,
        reason: error instanceof Error ? error.message : "The job feed failed.",
      });
    }
  }
  const reported = new Set(input.reportedIds);
  const fresh = candidates
    .filter((entry) => !reported.has(entry.job.id))
    .sort((left, right) => right.job.breakdown.composite - left.job.breakdown.composite);
  const picked = reserveFields(fresh, 3);
  const live = await keepLive(
    picked.map((entry) => ({ listing: entry.listing, job: { ...entry, url: entry.job.url } })),
    3,
  );
  const recommendations = live.map((entry) => present(entry, input.profile.code));
  return { recommendations, notify: recommendations.length > 0, log, considered: seen.size };
}

function reserveFields(entries: Candidate[], limit: number): Candidate[] {
  const picked: Candidate[] = [];
  const used = new Set<string>();
  const fields = [...new Set(entries.map((entry) => entry.field))];
  for (const field of fields) {
    if (picked.length >= limit) break;
    const best = entries.find((entry) => entry.field === field && !used.has(entry.job.id));
    if (best === undefined) continue;
    picked.push(best);
    used.add(best.job.id);
  }
  for (const entry of entries) {
    if (picked.length >= limit) break;
    if (used.has(entry.job.id)) continue;
    picked.push(entry);
    used.add(entry.job.id);
  }
  return picked.sort((left, right) => right.job.breakdown.composite - left.job.breakdown.composite);
}

function present(entry: Candidate, code: string): ScanRecommendation {
  return {
    id: entry.job.id,
    employer: entry.job.company,
    title: entry.job.title,
    field: entry.field,
    searchTitle: entry.searchTitle,
    applicationUrl: entry.job.url,
    source: entry.job.source,
    publishedAt: entry.job.publishedAt,
    salary: entry.job.salary,
    location: entry.job.location,
    composite: entry.job.breakdown.composite,
    interviewProbability: entry.job.breakdown.interviewProbability,
    breakdown: entry.job.breakdown,
    hollandCode: code,
    approveLine: `Reply APPROVE ${entry.job.company} ${entry.job.title} to create the tailored resume and cover letter.`,
  };
}
