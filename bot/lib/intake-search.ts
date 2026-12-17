/**
 * Rank public postings for the fixed intake personas.
 * Search words are taken from each person's interview. Scoring matches match_jobs.
 */
import { scoreListing, significantTokens } from "./fit.js";
import { type IntakePersona, INTAKE_PERSONAS, scoreIntake } from "./intake-personas.js";
import type { Listing } from "./listings.js";
import { profileGates } from "./screen.js";
import type { Profile, ScoredJob } from "./store.js";

/** Role phrases that already appear in that person's industry, headline, or answers. */
const QUERIES: Record<string, readonly string[]> = {
  "maya-chen": ["customer service", "clinic desk"],
  "andre-williams": ["office administration", "office coordination"],
  "priya-shah": ["junior software", "software"],
  "luis-ortega": ["software engineer"],
  "helen-okonkwo": ["bedside nurse", "nurse"],
  "darren-holt": ["electrician"],
  "naomi-brooks": ["accountant"],
  "marco-diaz": ["cook", "kitchen"],
  "grace-nguyen": ["science teacher", "high school"],
  "ruth-callahan": ["equipment sales", "sales"],
};

export function queriesFor(persona: IntakePersona): string[] {
  const queries = QUERIES[persona.id];
  if (queries === undefined) throw new Error(`No search queries for ${persona.id}`);
  return [...queries];
}

/** Resume text built only from the interview, so the scorer has something to compare. */
export function resumeFromInterview(persona: IntakePersona): string {
  const history = persona.paidWorkHistory
    ? `${persona.yearsExperience} years of paid work as of 2026.`
    : "No paid work history as of 2026.";
  return [persona.headline, `${persona.location}. ${persona.workMode}.`, history, persona.situation, ...persona.answers].join(
    "\n",
  );
}

export function profileFromPersona(persona: IntakePersona): Profile {
  const scored = scoreIntake(persona);
  return {
    answers: [...persona.answers],
    ratings: [...persona.ratings],
    scores: scored.interest.scores,
    code: scored.interest.code,
    letters: scored.interest.letters,
    families: scored.interest.families,
    onetTitles: [],
    resumeText: resumeFromInterview(persona),
    headline: persona.headline,
    location: persona.location,
    workMode: persona.workMode,
    yearsExperience: persona.yearsExperience,
    incomeFloor: persona.incomeFloor,
    nonnegotiables: persona.nonnegotiables,
  };
}

/** Same shortlist rule as match_jobs: keep the 30 listings whose title, category, or description shares the query. */
export function considerListings(listings: Listing[], query: string): Listing[] {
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

export function scoreCandidate(profile: Profile, listing: Listing): ScoredJob {
  const job = scoreListing(profile, listing);
  const extra = profileGates(profile, listing);
  return { ...job, gates: [...job.gates, ...extra], passed: job.passed && extra.length === 0 };
}

export function rankCandidates(profile: Profile, listings: Listing[]): ScoredJob[] {
  const seen = new Set<string>();
  const ranked: ScoredJob[] = [];
  for (const listing of listings) {
    if (seen.has(listing.id)) continue;
    seen.add(listing.id);
    ranked.push(scoreCandidate(profile, listing));
  }
  return ranked.sort((left, right) => right.breakdown.composite - left.breakdown.composite || left.title.localeCompare(right.title));
}

export function intakeProfiles(): { persona: IntakePersona; profile: Profile; queries: string[] }[] {
  return INTAKE_PERSONAS.map((persona) => ({
    persona,
    profile: profileFromPersona(persona),
    queries: queriesFor(persona),
  }));
}
