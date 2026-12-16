import { amlRules, type AmlRules } from "./rules.js";
import type { Listing } from "../listings.js";
import { openSourcePage } from "../verify.js";
import { dedupeOpenings } from "./dedupe.js";
import { discoverOpenings, isDirectEmployerUrl } from "./discover.js";
import { selectRecommendations, type Recommendation } from "./rank.js";
import type { Opening, ProviderLog } from "./types.js";

export async function runAmlScan(input: { reportedIds: string[]; now?: Date; rules?: AmlRules }): Promise<{
  recommendations: Recommendation[];
  notify: boolean;
  log: ProviderLog[];
  considered: number;
}> {
  const now = input.now ?? new Date();
  const rules = input.rules ?? amlRules;
  const discovered = await discoverOpenings(rules, now);
  const unique = dedupeOpenings(discovered.openings);
  const verified = await verifyCandidates(unique, now);
  const selected = selectRecommendations(verified, input.reportedIds, now, rules);
  return { ...selected, log: discovered.log, considered: unique.length };
}

async function verifyCandidates(openings: Opening[], now: Date): Promise<Opening[]> {
  const ordered = [...openings].sort((left, right) => Date.parse(right.publishedAt || "") - Date.parse(left.publishedAt || ""));
  const checked: Opening[] = [];
  let fetches = 0;
  for (const opening of ordered) {
    const url = opening.applicationUrl || opening.discoveryUrl;
    if (fetches >= 8 || url === "") {
      checked.push(opening);
      continue;
    }
    fetches += 1;
    const check = await openSourcePage(asListing(opening, url), { keepOlder: true });
    const finalUrl = check.listing.url;
    const direct = isDirectEmployerUrl(finalUrl);
    const foundDate = opening.publishedEvidence === "first-seen" && check.listing.publishedAt.trim() !== "";
    checked.push({
      ...opening,
      applicationUrl: direct ? finalUrl : opening.directEmployerLink ? opening.applicationUrl : "",
      verificationUrl: finalUrl,
      directEmployerLink: direct || (opening.directEmployerLink && opening.applicationUrl !== ""),
      active: check.active,
      activeEvidence: check.reason,
      checkedAt: now.toISOString(),
      publishedAt: foundDate ? check.listing.publishedAt : opening.publishedAt,
      publishedEvidence: foundDate ? "datePosted" : opening.publishedEvidence,
    });
  }
  return checked;
}

function asListing(opening: Opening, url: string): Listing {
  return {
    id: opening.id,
    title: opening.title,
    company: opening.employer,
    url,
    category: opening.pathway,
    tags: [],
    location: opening.location,
    salary: opening.salaryText,
    publishedAt: opening.publishedAt,
    description: opening.description,
    source: opening.source,
  };
}
