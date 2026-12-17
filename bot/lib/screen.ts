import type { Listing } from "./listings.js";
import type { Profile } from "./store.js";

const STOP = new Set([
  "about", "after", "again", "being", "could", "doing", "else", "even", "from",
  "have", "into", "just", "like", "more", "must", "need", "other", "right",
  "something", "that", "their", "them", "then", "there", "these", "they",
  "this", "title", "want", "what", "when", "will", "with", "work", "would",
]);

/** Extra gates that come from this person's questionnaire, not from a fixed career. */
export function profileGates(profile: Profile, listing: Listing): string[] {
  const text = `${listing.title}\n${listing.description}\n${listing.location}\n${listing.salary}`;
  const gates: string[] = [];
  const floor = yearlyFloor(profile.incomeFloor);
  const postedMax = yearlyMax(text);
  if (floor !== undefined && postedMax !== undefined && postedMax < floor) {
    gates.push(`Posted pay tops out below the $${floor.toLocaleString("en-US")} income floor.`);
  }
  const years = requiredYears(text);
  if (years !== undefined && years > profile.yearsExperience) {
    gates.push(`The posting requires about ${years} years and the profile has ${profile.yearsExperience}.`);
  }
  gates.push(...experienceMismatch(profile, listing));
  const missing = missingCredential(text, profile.resumeText);
  if (missing !== undefined) gates.push(missing);
  const place = locationGate(profile, text);
  if (place !== undefined) gates.push(place);
  for (const term of refusedTerms(profile.nonnegotiables)) {
    if (mentions(text, term)) gates.push(`The posting conflicts with a non-negotiable: ${term}.`);
  }
  return gates;
}

export function yearlyFloor(value: string): number | undefined {
  const match = value.replace(/,/g, "").match(/\$?\s*(\d{4,7})(?:\.\d+)?/);
  if (match?.[1] === undefined) return undefined;
  const amount = Number(match[1]);
  return amount >= 10_000 ? amount : undefined;
}

export function yearlyMax(text: string): number | undefined {
  const range = payRange(text);
  return range?.max;
}

/** Low end of a posted range. Hourly ranges are converted at 2,080 hours. */
export function yearlyMin(text: string): number | undefined {
  const range = payRange(text);
  return range?.min;
}

function payRange(text: string): { min: number; max: number } | undefined {
  const hourly = text.match(
    /\$?\s*(\d+(?:\.\d{1,2})?)\s*(?:-|–|to)\s*\$?\s*(\d+(?:\.\d{1,2})?)\s*(?:usd\s*)?(?:\/|per\s+)?(?:hour|hr|hourly)/i,
  );
  if (hourly?.[1] !== undefined && hourly[2] !== undefined) {
    const low = Number(hourly[1]);
    const high = Number(hourly[2]);
    if (low > 0 && low < 500 && high < 500) return { min: Math.round(low * 2080), max: Math.round(high * 2080) };
  }
  const annual = text.match(
    /\$?\s*(\d{2,3}(?:,\d{3})+|\d{4,7})\s*(?:-|–|to)\s*\$?\s*(\d{2,3}(?:,\d{3})+|\d{4,7})/,
  );
  if (annual?.[1] === undefined || annual[2] === undefined) return undefined;
  const min = Number(annual[1].replace(/,/g, ""));
  const max = Number(annual[2].replace(/,/g, ""));
  if (min < 10_000 || max < min) return undefined;
  return { min, max };
}

/**
 * Paid years a realistic hire for this title usually already has.
 * Missing means the title does not name a level.
 */
export function titleYears(title: string): number | undefined {
  const text = title.toLowerCase();
  if (/\b(intern|internship|trainee|apprentice|entry[ -]level)\b/.test(text)) return 0;
  if (/\b(chief|vice president|\bvp\b|head of)\b/.test(text)) return 12;
  if (/\bdirector\b/.test(text)) return 10;
  if (/\b(principal|distinguished)\b/.test(text)) return 8;
  if (/\bstaff\b/.test(text) && /\b(engineer|software|designer|scientist|data)\b/.test(text)) return 8;
  if (/\b(senior|sr\.?)\b/.test(text)) return 6;
  if (/\b(manager|management)\b/.test(text)) return 5;
  if (/\blead\b/.test(text) && !/lead generation/.test(text)) return 4;
  if (/\b(iii|iv)\b/.test(text)) return 5;
  if (/\bii\b/.test(text)) return 2;
  if (/\b(junior|jr\.?|associate|assistant|coordinator|representative|clerk|receptionist|aide|cashier)\b/.test(text)) {
    return 0;
  }
  return undefined;
}

/** Reasons this title or starting pay is an unrealistic hire for the paid years. */
export function experienceMismatch(profile: Profile, listing: Listing): string[] {
  const reasons: string[] = [];
  const level = titleYears(listing.title);
  if (level !== undefined && profile.yearsExperience < level - 1) {
    reasons.push(
      `The title is a ${level}-year role and the profile has ${profile.yearsExperience} years of paid work.`,
    );
  }
  const startingPay = yearlyMin(`${listing.title}\n${listing.description}\n${listing.salary}`);
  const ceiling = payCeiling(profile.yearsExperience);
  if (startingPay !== undefined && startingPay > ceiling) {
    reasons.push(
      `Posted pay starts at $${startingPay.toLocaleString("en-US")}, above the $${ceiling.toLocaleString("en-US")} a profile with ${profile.yearsExperience} years of paid work is hired at.`,
    );
  }
  return reasons;
}

/** Highest posted starting pay that is still a plausible hire for this many paid years. */
export function payCeiling(years: number): number {
  if (years <= 0) return 90_000;
  if (years <= 2) return 120_000;
  if (years <= 5) return 170_000;
  if (years <= 9) return 230_000;
  if (years <= 14) return 320_000;
  return 500_000;
}

function requiredYears(text: string): number | undefined {
  let required: number | undefined;
  for (const sentence of text.split(/[.\n•]/)) {
    const match = sentence.match(/(\d{1,2})\s*\+?\s*years/i);
    if (match?.[1] === undefined) continue;
    if (/preferred|or equivalent|nice to have|ideally|a plus|bonus|not required/i.test(sentence)) continue;
    if (
      /\b(we have|we've|our|company|organization|founded|in business|backed by|for \d+)\b/i.test(sentence) &&
      !/\byou\b|\bcandidate\b/i.test(sentence)
    ) {
      continue;
    }
    if (!/\b(required|must|minimum|at least|experience|you have|you'll need|you will need)\b/i.test(sentence)) continue;
    const value = Number(match[1]);
    if (required === undefined || value > required) required = value;
  }
  return required;
}

function missingCredential(text: string, resume: string): string | undefined {
  const body = resume.toLowerCase();
  if (/bachelor(?:'s|’s)?(?: degree)?.{0,40}required|required[^.]{0,40}bachelor/i.test(text)) {
    if (!/(?<!no |without )\bbachelor|\bbachelor of|\bb\.s\.|\bb\.a\./i.test(body)) {
      return "A bachelor's degree is required and the resume does not show one.";
    }
  }
  const credential = text.match(/\b(RN|CPA|PE license|bar admission|security clearance|TS\/SCI)\b[^.]{0,24}required|required[^.]{0,24}\b(RN|CPA|security clearance)/i);
  const name = credential?.[1] ?? credential?.[2];
  if (name !== undefined && !body.includes(name.toLowerCase())) {
    return `The posting requires ${name} and the resume does not show it.`;
  }
  return undefined;
}

function locationGate(profile: Profile, text: string): string | undefined {
  const onsite = /\bon-?site\b|\bin[- ]office\b|\bmust be (?:located|based) in\b/i.test(text);
  const remote = /\bremote\b/i.test(text);
  if (profile.workMode === "remote" && onsite && !remote) {
    return "The posting requires on-site work and the profile is remote only.";
  }
  if (profile.workMode !== "hybrid" && profile.workMode !== "onsite") return undefined;
  const must = text.match(/must (?:live|reside|be located|be based) in ([^.\n]{2,60})/i)?.[1]?.toLowerCase() ?? "";
  if (must === "" || remote) return undefined;
  const tokens = profile.location.toLowerCase().split(/[^a-z]+/).filter((token) => token.length > 2);
  if (tokens.length === 0) return undefined;
  if (tokens.some((token) => must.includes(token))) return undefined;
  return "The posting requires a place outside the location on the profile.";
}

export function refusedTerms(nonnegotiables: string): string[] {
  const terms = new Set<string>();
  const clauses = nonnegotiables.split(/,|;|\n|\bor\b|\band\b/i);
  for (const clause of clauses) {
    const cleaned = clause.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    const refused = cleaned.match(/^(?:no|not|never|refuse|without|avoid)\s+(.+)/)?.[1]?.trim();
    const phrase = refused ?? cleaned;
    if (phrase.length < 4) continue;
    const words = phrase.split(" ").filter((word) => word.length > 3 && !STOP.has(word));
    if (words.length === 0) continue;
    terms.add(words.slice(0, 4).join(" "));
  }
  return [...terms];
}

function mentions(text: string, term: string): boolean {
  const needle = term.toLowerCase();
  return text.toLowerCase().includes(needle);
}
