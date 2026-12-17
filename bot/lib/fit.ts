import type { Listing } from "./listings.js";
import { interestFit } from "./riasec.js";
import { experienceMismatch, titleYears } from "./screen.js";
import type { Profile, ScoreBreakdown, ScoredJob } from "./store.js";

export const COMPOSITE_THRESHOLD = 70;
export const REQUIRED_COVERAGE_THRESHOLD = 0.25;

const STOP = new Set([
  "about", "with", "that", "this", "from", "your", "have", "will", "their", "they",
  "them", "been", "were", "which", "when", "where", "what", "into", "over", "than",
  "then", "also", "such", "using", "used", "ability", "strong", "including", "across",
  "within", "other", "these", "those", "work", "role", "team", "years", "year",
  "experience", "required", "requirements", "preferred", "must", "skills", "skill",
  "plus", "well", "able", "looking", "join", "our", "you", "and", "the", "for",
  "are", "job", "to", "of", "in", "on", "or", "an", "as", "at", "be", "by", "do",
  "is", "it", "we", "a",
]);

export function significantTokens(text: string): string[] {
  const found = text.toLowerCase().match(/[a-z][a-z0-9+#.]{1,}/g) ?? [];
  return found.filter((token) => !STOP.has(token));
}

function coverage(left: string[], right: Set<string>): number {
  if (left.length === 0) return 0.5;
  const hits = left.filter((token) => right.has(token)).length;
  return hits / left.length;
}

function requirementLines(description: string): string[] {
  const lines = description
    .split(/\n+/)
    .map((line) => line.replace(/^[\s\-*•]+/, "").trim())
    .filter((line) => line.length > 25 && line.length < 220);
  const keyed = lines.filter((line) =>
    /required|must|minimum|you have|you'll need|qualifications|experience with/i.test(line),
  );
  return (keyed.length >= 3 ? keyed : lines).slice(0, 12);
}

/** Cross-functional families. A posting word and a resume word count as the same skill when they share a family. */
const SKILL_FAMILIES: Record<string, string> = {
  research: "research",
  analysis: "research",
  analyze: "research",
  analytical: "research",
  insight: "research",
  experiment: "research",
  hypothesis: "research",
  dataset: "research",
  data: "research",
  metric: "research",
  statistic: "research",
  write: "communication",
  writing: "communication",
  writer: "communication",
  edit: "communication",
  editor: "communication",
  content: "communication",
  copy: "communication",
  narrative: "communication",
  story: "communication",
  present: "communication",
  presentation: "communication",
  messaging: "communication",
  design: "design",
  designer: "design",
  visual: "design",
  brand: "design",
  prototype: "design",
  layout: "design",
  ux: "design",
  ui: "design",
  figma: "design",
  creative: "design",
  build: "build",
  built: "build",
  software: "build",
  develop: "build",
  developer: "build",
  engineer: "build",
  engineering: "build",
  code: "build",
  coding: "build",
  api: "build",
  system: "build",
  organize: "coordinate",
  organization: "coordinate",
  schedule: "coordinate",
  process: "coordinate",
  procedure: "coordinate",
  operation: "coordinate",
  project: "coordinate",
  program: "coordinate",
  plan: "coordinate",
  planning: "coordinate",
  workflow: "coordinate",
  lead: "lead",
  leader: "lead",
  leadership: "lead",
  manage: "lead",
  manager: "lead",
  mentor: "lead",
  coach: "lead",
  coaching: "lead",
  strategy: "lead",
  strategic: "lead",
  stakeholder: "lead",
  teach: "people",
  teaching: "people",
  train: "people",
  training: "people",
  counsel: "people",
  customer: "people",
  client: "people",
  support: "people",
  success: "people",
  service: "people",
  sell: "commercial",
  sale: "commercial",
  negotiate: "commercial",
  negotiation: "commercial",
  partnership: "commercial",
  revenue: "commercial",
  pipeline: "commercial",
  account: "commercial",
  budget: "finance",
  budgeting: "finance",
  forecast: "finance",
  accounting: "finance",
  accountant: "finance",
  payroll: "finance",
  audit: "finance",
  compliance: "finance",
  finance: "finance",
  financial: "finance",
  repair: "hands-on",
  mechanic: "hands-on",
  equipment: "hands-on",
  install: "hands-on",
  installation: "hands-on",
  machine: "hands-on",
  machinery: "hands-on",
  construction: "hands-on",
  technician: "hands-on",
};

function stem(token: string): string {
  if (token.length > 4 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

function skillFamilies(text: string): Set<string> {
  const families = new Set<string>();
  for (const token of significantTokens(text)) {
    const family = SKILL_FAMILIES[stem(token)] ?? SKILL_FAMILIES[token];
    if (family !== undefined) families.add(family);
  }
  return families;
}

function lineFamilies(line: string): Set<string> {
  return skillFamilies(line);
}

function evidenceText(profile: Profile): string {
  const answers = Array.isArray(profile.answers) ? profile.answers : [];
  return [profile.resumeText, ...answers].join("\n");
}

function seniorityScore(years: number, title: string, description: string): number {
  const scores: number[] = [];
  const found = [...description.matchAll(/(\d{1,2})\+?\s+years/gi)].map((match) => Number(match[1]));
  if (found.length > 0) scores.push(yearsBand(years, Math.max(...found)));
  const expected = titleYears(title);
  if (expected !== undefined) scores.push(years >= expected ? 1 : years >= expected - 1 ? 0.55 : 0.15);
  if (scores.length === 0) return 0.75;
  return Math.min(...scores);
}

function yearsBand(years: number, required: number): number {
  if (years >= required && years <= required + 4) return 1;
  if (years > required + 6) return 0.6;
  if (years > required + 4) return 0.8;
  if (years >= required - 1) return 0.55;
  return 0.15;
}

function recencyScore(resumeText: string): number {
  if (/20(2[3-9]|[3-9]\d)/.test(resumeText)) return 1;
  if (/202[0-2]/.test(resumeText)) return 0.6;
  return 0.4;
}

function domainScore(profile: Profile, listing: Listing): number {
  const titleOverlap = coverage(
    significantTokens(listing.title).filter((token) => token.length >= 4),
    new Set(significantTokens(profile.headline)),
  );
  const restriction = listing.location.toLowerCase();
  const location = profile.location.toLowerCase();
  const worldwide = restriction === "" || /worldwide|anywhere|global|remote/.test(restriction);
  const locationTokens = restriction.split(/[^a-z]+/).filter((token) => token.length > 2);
  const locationFit =
    worldwide || locationTokens.some((token) => location.includes(token)) ? 1 : 0.35;
  return Math.max(0, Math.min(1, titleOverlap * 0.7 + locationFit * 0.3));
}

function interviewProbability(composite: number): number {
  const probability = 1 / (1 + Math.exp(-(composite - COMPOSITE_THRESHOLD) / 12));
  return Math.round(probability * 100) / 100;
}

export function scoreListing(profile: Profile, listing: Listing): ScoredJob {
  const person = skillFamilies(evidenceText(profile));
  const lines = requirementLines(listing.description);
  const judged = lines
    .map((line) => {
      const families = lineFamilies(line);
      if (families.size === 0) return undefined;
      return [...families].some((family) => person.has(family));
    })
    .filter((covered): covered is boolean => covered !== undefined);
  const coveredCount = judged.filter((covered) => covered).length;
  const postingFamilies = skillFamilies(listing.description);
  const familyCoverage =
    postingFamilies.size === 0
      ? 0.5
      : [...postingFamilies].filter((family) => person.has(family)).length / postingFamilies.size;
  const requiredCoverage = judged.length === 0 ? familyCoverage : coveredCount / judged.length;
  const preferredCoverage = familyCoverage;
  const seniority = seniorityScore(profile.yearsExperience, listing.title, listing.description);
  const recency = recencyScore(profile.resumeText);
  const domain = domainScore(profile, listing);
  const interest = interestFit(profile.letters, `${listing.title} ${listing.category} ${listing.tags.join(" ")}`);
  const weighted = Math.round(
    100 *
      (requiredCoverage * 0.35 +
        preferredCoverage * 0.1 +
        seniority * 0.15 +
        recency * 0.1 +
        domain * 0.1 +
        interest * 0.2),
  );
  const composite = experienceMismatch(profile, listing).length > 0 ? Math.min(weighted, 55) : weighted;
  const breakdown: ScoreBreakdown = {
    requiredCoverage: round3(requiredCoverage),
    preferredCoverage: round3(preferredCoverage),
    seniority: round3(seniority),
    recency: round3(recency),
    domain: round3(domain),
    interest: round3(interest),
    composite,
    interviewProbability: interviewProbability(composite),
  };
  const gates: string[] = [];
  if (/clearance|ts\/sci|top secret/i.test(listing.description) && !/clearance/i.test(profile.resumeText)) {
    gates.push("The posting requires a clearance the resume does not show.");
  }
  const onsite = /\bon-?site\b|\bin[- ]office\b|\bmust be located\b/i.test(listing.description);
  const remoteOk = /\bremote\b/i.test(`${listing.title} ${listing.description} ${listing.location}`);
  if (profile.workMode === "remote" && onsite && !remoteOk) {
    gates.push("The posting requires on-site work and the profile is remote only.");
  }
  if (judged.length >= 3 && requiredCoverage < REQUIRED_COVERAGE_THRESHOLD) {
    gates.push("Transferable-skill coverage is below 25%.");
  }
  if (composite < COMPOSITE_THRESHOLD) {
    gates.push(`Composite ${composite} is below ${COMPOSITE_THRESHOLD}.`);
  }
  const coverLetterNeeded = /cover letter/i.test(listing.description);
  return {
    id: listing.id,
    title: listing.title,
    company: listing.company,
    url: listing.url,
    category: listing.category,
    location: listing.location,
    salary: listing.salary,
    publishedAt: listing.publishedAt,
    description: listing.description,
    coverLetterNeeded,
    source: listing.source,
    gates,
    passed: gates.length === 0,
    breakdown,
  };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function resumeStaysGrounded(source: string, tailored: string): boolean {
  if (/\b(lorem ipsum|\[company\]|\[insert|todo:)/i.test(tailored)) return false;
  const anchors = [...new Set(significantTokens(source).filter((token) => token.length >= 6))].slice(0, 40);
  if (anchors.length < 8) return tailored.trim().length >= 200;
  const body = tailored.toLowerCase();
  const hits = anchors.filter((token) => body.includes(token)).length;
  return hits / anchors.length >= 0.45;
}
