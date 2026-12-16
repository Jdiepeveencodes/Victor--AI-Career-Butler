import { amlRules, type AmlRules } from "./rules.js";
import { fetchListings, plainText, type Listing } from "../listings.js";
import { greenhousePublication } from "./dates.js";
import { pathwayFor } from "./filters.js";
import type { Opening, Pathway, ProviderLog } from "./types.js";

const PATHWAY_TITLE = /\baml\b|\bbsa\b|\bkyc\b|financial crime|sanction|fraud|siu|dispute|investigator|claims analyst|compliance analyst/i;
const AGGREGATOR = /(?:^|\.)(?:jobicy\.com|remotive\.com|remoteok\.com|weworkremotely\.com|himalayas\.app|dailyremote\.com|linkedin\.com|indeed\.com|builtin\.com|simplyhired\.com|wellfound\.com)$/i;
const QUERIES = ["AML analyst", "fraud investigator"];

export function isDirectEmployerUrl(value: string): boolean {
  try {
    return value.startsWith("https://") && !AGGREGATOR.test(new URL(value).hostname);
  } catch {
    return false;
  }
}

export async function discoverOpenings(rules: AmlRules = amlRules, now = new Date()): Promise<{ openings: Opening[]; log: ProviderLog[] }> {
  const crawledAt = now.toISOString();
  const log: ProviderLog[] = [];
  const openings: Opening[] = [];
  log.push({
    provider: "web-search",
    status: "unavailable",
    count: 0,
    reason: "No search provider is configured in this project.",
  });
  for (const employer of rules.watchlist) {
    if (employer.kind === "unconfigured") {
      log.push({ provider: employer.employer, status: "unavailable", count: 0, reason: employer.reason });
      continue;
    }
    if (employer.kind === "greenhouse") {
      const result = await greenhouse(employer.employer, employer.token, crawledAt);
      log.push(result.log);
      openings.push(...result.openings);
      continue;
    }
    if (employer.kind === "lever") {
      const result = await lever(employer.employer, employer.site, crawledAt);
      log.push(result.log);
      openings.push(...result.openings);
      continue;
    }
    const result = await ashby(employer.employer, employer.board, crawledAt);
    log.push(result.log);
    openings.push(...result.openings);
  }
  const feeds = await targetedFeeds(crawledAt);
  log.push(...feeds.log);
  openings.push(...feeds.openings);
  for (const lead of rules.leads) {
    if (lead.mode === "unavailable" && !log.some((entry) => entry.provider === lead.name)) {
      log.push({ provider: lead.name, status: "unavailable", count: 0, reason: lead.reason ?? "No documented public listing interface." });
    }
  }
  return { openings, log };
}

async function greenhouse(employer: string, token: string, crawledAt: string): Promise<{ openings: Opening[]; log: ProviderLog }> {
  const provider = `${employer} Greenhouse`;
  try {
    const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`, {
      headers: { accept: "application/json", "user-agent": "VictorCareerAgent/0.1" },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      return { openings: [], log: { provider, status: "unavailable", count: 0, reason: `Greenhouse responded ${response.status}.` } };
    }
    const body: unknown = await response.json();
    const jobs = typeof body === "object" && body !== null && Array.isArray((body as { jobs?: unknown }).jobs) ? (body as { jobs: unknown[] }).jobs : [];
    const openings = jobs.flatMap((job) => readGreenhouse(employer, job, crawledAt));
    return {
      openings,
      log: {
        provider,
        status: openings.length > 0 ? "ran" : "zero",
        count: openings.length,
        reason: openings.length > 0 ? "" : `The board returned ${jobs.length} jobs and none matched the pathway titles.`,
      },
    };
  } catch {
    return { openings: [], log: { provider, status: "unavailable", count: 0, reason: "The Greenhouse board could not be opened." } };
  }
}

function readGreenhouse(employer: string, value: unknown, crawledAt: string): Opening[] {
  if (typeof value !== "object" || value === null) return [];
  const job = value as Record<string, unknown>;
  const title = text(job.title);
  if (!PATHWAY_TITLE.test(title)) return [];
  const url = text(job.absolute_url);
  const id = text(job.id);
  if (url === "" || id === "") return [];
  const dates = greenhousePublication(job, crawledAt);
  const location = typeof job.location === "object" && job.location !== null ? text((job.location as { name?: unknown }).name) : "";
  const content = plainText(text(job.content)).slice(0, 4500);
  const salaryText = metadataText(job.metadata);
  const requisitionId = text(job.requisition_id) || id;
  return [
    baseOpening({
      id: `gh${id}`.slice(0, 40),
      employer: text(job.company_name) || employer,
      title,
      requisitionId,
      pathway: pathwayFor(title, content),
      discoveryUrl: url,
      applicationUrl: url,
      description: content,
      location,
      salaryText,
      source: "Greenhouse",
      directEmployerLink: isDirectEmployerUrl(url),
      ...dates,
    }),
  ];
}

async function lever(employer: string, site: string, crawledAt: string): Promise<{ openings: Opening[]; log: ProviderLog }> {
  const provider = `${employer} Lever`;
  try {
    const response = await fetch(`https://api.lever.co/v0/postings/${site}?mode=json`, {
      headers: { accept: "application/json", "user-agent": "VictorCareerAgent/0.1" },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return { openings: [], log: { provider, status: "unavailable", count: 0, reason: `Lever responded ${response.status}.` } };
    const body: unknown = await response.json();
    if (!Array.isArray(body)) return { openings: [], log: { provider, status: "unavailable", count: 0, reason: "Lever returned an unexpected payload." } };
    const openings = body.flatMap((job) => readLever(employer, job, crawledAt));
    return { openings, log: { provider, status: openings.length > 0 ? "ran" : "zero", count: openings.length, reason: openings.length > 0 ? "" : "No pathway titles." } };
  } catch {
    return { openings: [], log: { provider, status: "unavailable", count: 0, reason: "The Lever board could not be opened." } };
  }
}

function readLever(employer: string, value: unknown, crawledAt: string): Opening[] {
  if (typeof value !== "object" || value === null) return [];
  const job = value as Record<string, unknown>;
  const title = text(job.text);
  if (!PATHWAY_TITLE.test(title)) return [];
  const url = text(job.applyUrl) || text(job.hostedUrl);
  const id = text(job.id);
  if (url === "" || id === "") return [];
  const categories = typeof job.categories === "object" && job.categories !== null ? (job.categories as Record<string, unknown>) : {};
  const description = plainText(`${text(job.description)} ${listText(job.lists)}`).slice(0, 4500);
  const created = typeof job.createdAt === "number" ? new Date(job.createdAt).toISOString() : "";
  return [
    baseOpening({
      id: `lv${id}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40),
      employer,
      title,
      requisitionId: id,
      pathway: pathwayFor(title, description),
      discoveryUrl: text(job.hostedUrl) || url,
      applicationUrl: url,
      description,
      location: text(categories.location),
      commitment: text(categories.commitment),
      salaryText: "",
      source: "Lever",
      directEmployerLink: isDirectEmployerUrl(url),
      publishedAt: created,
      publishedEvidence: created === "" ? "first-seen" : "datePosted",
      updatedAt: typeof job.updatedAt === "number" ? new Date(job.updatedAt).toISOString() : "",
      crawledAt,
      firstSeenAt: crawledAt,
    }),
  ];
}

async function ashby(employer: string, board: string, crawledAt: string): Promise<{ openings: Opening[]; log: ProviderLog }> {
  const provider = `${employer} Ashby`;
  try {
    const response = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`, {
      headers: { accept: "application/json", "user-agent": "VictorCareerAgent/0.1" },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return { openings: [], log: { provider, status: "unavailable", count: 0, reason: `Ashby responded ${response.status}.` } };
    const body: unknown = await response.json();
    const jobs = typeof body === "object" && body !== null && Array.isArray((body as { jobs?: unknown }).jobs) ? (body as { jobs: unknown[] }).jobs : [];
    const openings = jobs.flatMap((job) => readAshby(employer, job, crawledAt));
    return { openings, log: { provider, status: openings.length > 0 ? "ran" : "zero", count: openings.length, reason: openings.length > 0 ? "" : "No pathway titles." } };
  } catch {
    return { openings: [], log: { provider, status: "unavailable", count: 0, reason: "The Ashby board could not be opened." } };
  }
}

function readAshby(employer: string, value: unknown, crawledAt: string): Opening[] {
  if (typeof value !== "object" || value === null) return [];
  const job = value as Record<string, unknown>;
  const title = text(job.title);
  if (!PATHWAY_TITLE.test(title)) return [];
  const url = text(job.applyUrl) || text(job.jobUrl);
  const id = text(job.id);
  if (url === "" || id === "") return [];
  const description = plainText(text(job.descriptionHtml) || text(job.descriptionPlain)).slice(0, 4500);
  const published = text(job.publishedAt) || text(job.publishedDate);
  return [
    baseOpening({
      id: `ab${id}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40),
      employer,
      title,
      requisitionId: id,
      pathway: pathwayFor(title, description),
      discoveryUrl: text(job.jobUrl) || url,
      applicationUrl: url,
      description,
      location: text(job.location),
      commitment: text(job.employmentType),
      salaryText: text(job.compensationTierSummary),
      source: "Ashby",
      directEmployerLink: isDirectEmployerUrl(url),
      publishedAt: published,
      publishedEvidence: published === "" ? "first-seen" : "datePosted",
      updatedAt: "",
      crawledAt,
      firstSeenAt: crawledAt,
    }),
  ];
}

async function targetedFeeds(crawledAt: string): Promise<{ openings: Opening[]; log: ProviderLog[] }> {
  const counts = new Map<string, number>();
  const openings: Opening[] = [];
  const reasons: string[] = [];
  for (const query of QUERIES) {
    try {
      const feed = await fetchListings(query);
      reasons.push(...feed.errors);
      for (const listing of feed.listings) {
        if (!PATHWAY_TITLE.test(`${listing.title} ${listing.category}`)) continue;
        counts.set(listing.source, (counts.get(listing.source) ?? 0) + 1);
        openings.push(fromListing(listing, crawledAt));
      }
    } catch (error) {
      reasons.push(error instanceof Error ? error.message : "A job feed failed.");
    }
  }
  const names = ["Jobicy", "Remotive", "Remote OK", "We Work Remotely", "Himalayas", "USAJobs"];
  const log = names.map((name) => {
    if (name === "USAJobs" && (process.env.USAJOBS_API_KEY?.trim() === "" || process.env.USAJOBS_EMAIL?.trim() === "" || process.env.USAJOBS_API_KEY === undefined)) {
      return { provider: name, status: "skipped" as const, count: 0, reason: "USAJOBS_API_KEY or USAJOBS_EMAIL is not set." };
    }
    const count = counts.get(name) ?? 0;
    const error = reasons.find((reason) => reason.toLowerCase().includes(name.toLowerCase().split(" ")[0] ?? name));
    if (error !== undefined && count === 0) return { provider: name, status: "unavailable" as const, count: 0, reason: error };
    if (count === 0) return { provider: name, status: "zero" as const, count: 0, reason: "The targeted search returned no pathway titles." };
    return { provider: name, status: "ran" as const, count, reason: "" };
  });
  return { openings, log };
}

function fromListing(listing: Listing, crawledAt: string): Opening {
  const direct = isDirectEmployerUrl(listing.url);
  return baseOpening({
    id: listing.id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40),
    employer: listing.company,
    title: listing.title,
    requisitionId: "",
    pathway: pathwayFor(listing.title, listing.description),
    discoveryUrl: listing.url,
    applicationUrl: direct ? listing.url : "",
    description: listing.description,
    location: listing.location,
    salaryText: listing.salary,
    source: listing.source,
    directEmployerLink: direct,
    publishedAt: listing.publishedAt,
    publishedEvidence: listing.publishedAt.trim() === "" ? "first-seen" : "feed",
    updatedAt: "",
    crawledAt,
    firstSeenAt: crawledAt,
  });
}

function baseOpening(partial: Omit<Opening, "verificationUrl" | "commitment" | "checkedAt" | "active" | "activeEvidence" | "rejectionReason"> & { commitment?: string }): Opening {
  return {
    commitment: "",
    verificationUrl: "",
    checkedAt: "",
    active: null,
    activeEvidence: "",
    rejectionReason: "",
    ...partial,
  };
}

function metadataText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .map((entry) => {
      if (typeof entry !== "object" || entry === null) return "";
      const record = entry as Record<string, unknown>;
      return `${text(record.name)} ${text(record.value)}`;
    })
    .filter((line) => /\$|salary|pay/i.test(line))
    .join(" ");
}

function listText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .map((entry) => (typeof entry === "object" && entry !== null ? text((entry as { content?: unknown }).content) : ""))
    .join(" ");
}

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

export function blankOpening(overrides: Partial<Opening> & Pick<Opening, "employer" | "title">): Opening {
  const crawledAt = "2026-12-01T12:00:00.000Z";
  return baseOpening({
    id: overrides.id ?? "fixture1",
    employer: overrides.employer,
    title: overrides.title,
    requisitionId: overrides.requisitionId ?? "REQ-1",
    pathway: overrides.pathway ?? ("fraud" as Pathway),
    discoveryUrl: overrides.discoveryUrl ?? "https://example.com/jobs/1",
    applicationUrl: overrides.applicationUrl ?? "https://boards.greenhouse.io/example/jobs/1",
    description: overrides.description ?? "",
    location: overrides.location ?? "Remote, United States",
    salaryText: overrides.salaryText ?? "",
    source: overrides.source ?? "fixture",
    directEmployerLink: overrides.directEmployerLink ?? true,
    publishedAt: overrides.publishedAt ?? "2026-11-30T12:00:00.000Z",
    publishedEvidence: overrides.publishedEvidence ?? "first_published",
    updatedAt: overrides.updatedAt ?? "",
    crawledAt,
    firstSeenAt: crawledAt,
    commitment: overrides.commitment,
  });
}
