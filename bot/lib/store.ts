import type { HollandLetter } from "./riasec.js";

export const PROFILE_KEY = "profile";
export const MATCHES_KEY = "matches";
export const TARGETS_KEY = "searchTargets";
export const DECISIONS_KEY = "jobDecisions";
export const BOARD_KEY = "jobBoard";
export const NOTION_DATABASE_KEY = "notionDatabaseId";

export type WorkMode = "remote" | "hybrid" | "onsite" | "flexible";

export type Profile = {
  answers: string[];
  ratings: number[];
  scores: Record<HollandLetter, number>;
  code: string;
  letters: HollandLetter[];
  families: { letter: HollandLetter; summary: string }[];
  onetTitles: string[];
  resumeText: string;
  headline: string;
  location: string;
  workMode: WorkMode;
  yearsExperience: number;
  incomeFloor: string;
  nonnegotiables: string;
};

export type ScoreBreakdown = {
  requiredCoverage: number;
  preferredCoverage: number;
  seniority: number;
  recency: number;
  domain: number;
  interest: number;
  composite: number;
  interviewProbability: number;
};

export type ScoredJob = {
  id: string;
  title: string;
  company: string;
  url: string;
  category: string;
  location: string;
  salary: string;
  publishedAt: string;
  description: string;
  coverLetterNeeded: boolean;
  source: string;
  gates: string[];
  passed: boolean;
  breakdown: ScoreBreakdown;
};

export type MatchSnapshot = {
  fetchedAt: string;
  query: string;
  jobs: ScoredJob[];
};

export type SearchTarget = {
  field: string;
  titles: string[];
};

export type SearchPlan = {
  savedAt: string;
  targets: SearchTarget[];
};

export type JobStatus = "Matching" | "Applied" | "Passed";

export type TrackedJob = {
  id: string;
  title: string;
  company: string;
  url: string;
  field: string;
  searchTitle: string;
  status: JobStatus;
  composite: number;
  interviewProbability: number;
  salary: string;
  location: string;
  updatedAt: string;
};

export type ApplicationStatus = "pending" | "approved";

export type ApplicationRecord = {
  jobId: string;
  title: string;
  company: string;
  url: string;
  composite: number;
  interviewProbability: number;
  tailoredResume: string;
  coverLetter: string | null;
  status: ApplicationStatus;
  queuedAt: string;
  approvedAt: string | null;
};

export function applicationKey(jobId: string): string {
  return `application:${jobId}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readProfile(value: unknown): Profile | undefined {
  if (!isObject(value)) return undefined;
  if (typeof value.resumeText !== "string" || typeof value.headline !== "string") return undefined;
  if (!Array.isArray(value.answers)) return undefined;
  if (typeof value.code !== "string" || !Array.isArray(value.letters)) return undefined;
  return value as Profile;
}

export function readSearchPlan(value: unknown): SearchPlan | undefined {
  if (!isObject(value) || !Array.isArray(value.targets)) return undefined;
  const targets: SearchTarget[] = [];
  for (const entry of value.targets) {
    if (!isObject(entry) || typeof entry.field !== "string" || !Array.isArray(entry.titles)) continue;
    const titles = entry.titles.filter((title): title is string => typeof title === "string" && title.trim() !== "");
    if (entry.field.trim() === "" || titles.length === 0) continue;
    targets.push({ field: entry.field, titles });
  }
  if (targets.length === 0) return undefined;
  return { savedAt: typeof value.savedAt === "string" ? value.savedAt : "", targets };
}

export function readDecisions(value: unknown): Record<string, TrackedJob> {
  if (!isObject(value)) return {};
  const decisions: Record<string, TrackedJob> = {};
  for (const [id, entry] of Object.entries(value)) {
    if (!isObject(entry) || typeof entry.status !== "string" || typeof entry.url !== "string") continue;
    if (entry.status !== "Matching" && entry.status !== "Applied" && entry.status !== "Passed") continue;
    decisions[id] = entry as TrackedJob;
  }
  return decisions;
}

export function readBoard(value: unknown): TrackedJob[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is TrackedJob => isObject(entry) && typeof entry.id === "string");
}

export function readMatches(value: unknown): MatchSnapshot | undefined {
  if (!isObject(value) || !Array.isArray(value.jobs)) return undefined;
  return value as MatchSnapshot;
}

export function readApplication(value: unknown): ApplicationRecord | undefined {
  if (!isObject(value)) return undefined;
  if (typeof value.jobId !== "string" || typeof value.status !== "string") return undefined;
  if (typeof value.tailoredResume !== "string") return undefined;
  return value as ApplicationRecord;
}
