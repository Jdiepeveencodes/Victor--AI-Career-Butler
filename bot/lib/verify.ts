import { plainText, type Listing } from "./listings.js";

const RECENT_MS = 45 * 24 * 60 * 60 * 1000;
const AGGREGATORS = [
  "jobicy.com",
  "remotive.com",
  "remoteok.com",
  "weworkremotely.com",
  "himalayas.app",
  "workingnomads.com",
  "remote.co",
  "jobgether.com",
  "hiring.cafe",
  "builtin.com",
  "wellfound.com",
  "welcometothejungle.com",
  "linkedin.com",
  "indeed.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "monster.com",
  "simplyhired.com",
  "governmentjobs.com",
];
const ATS_HOST = /(?:^|\.)(?:greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com|jobvite\.com|breezy\.hr|bamboohr\.com|recruitee\.com|comeet\.com|pinpointhq\.com|applytojob\.com)$/i;
const CLOSED = /no longer accepting applications|we are no longer accepting|this (?:job|position|role|posting) (?:has expired|is no longer available|has been filled|is closed)|position (?:has been|was) filled|the job has been filled|posting (?:has )?expired|this career opportunity is no longer|job you are looking for is no longer/i;
const blockedHosts = new Set<string>();

export type SourceCheck = {
  active: boolean;
  recent: boolean;
  reason: string;
  listing: Listing;
};

type Page = { status: number; url: string; html: string };

export type PageCheckOptions = { keepOlder?: boolean };

/** Open the posting, follow it to the company page when the board links out, and keep it only when that page is still open and recent. */
export async function openSourcePage(listing: Listing, options?: PageCheckOptions): Promise<SourceCheck> {
  if (hostIsBlocked(listing.url)) {
    return held(listing, "The source page refused the check.");
  }
  const board = await loadPage(listing.url);
  if (board === undefined) {
    return held(listing, "The source page could not be opened.");
  }
  if (board.status === 404 || board.status === 410) {
    return held(listing, "The source page no longer exists.");
  }
  if (board.status >= 400) {
    return held(listing, "The source page refused the check.");
  }
  const companyUrl = aggregatorHost(board.url) ? companyApplicationUrl(board.html, board.url) : undefined;
  const page = companyUrl !== undefined ? await loadPage(companyUrl) : board;
  if (page === undefined) {
    return held(listing, "The company page linked from the posting could not be opened.");
  }
  if (page.status === 404 || page.status === 410) {
    return held({ ...listing, url: page.url }, "The company page says this posting is gone.");
  }
  if (page.status >= 400) {
    return held({ ...listing, url: page.url }, "The company page refused the check.");
  }
  return judgePostingPage(listing, page, options);
}

export async function keepLive<T extends { url: string }>(
  ordered: { listing: Listing; job: T }[],
  limit: number,
): Promise<T[]> {
  const kept: T[] = [];
  const seen = new Set<string>();
  let fetches = 0;
  for (const entry of ordered) {
    if (kept.length >= limit || fetches >= 12) break;
    if (seen.has(entry.listing.id) || hostIsBlocked(entry.listing.url)) continue;
    seen.add(entry.listing.id);
    fetches += 1;
    const check = await openSourcePage(entry.listing);
    if (!check.active || !check.recent) continue;
    const next = { ...entry.job, url: check.listing.url };
    if ("publishedAt" in next && check.listing.publishedAt !== "") {
      (next as { publishedAt: string }).publishedAt = check.listing.publishedAt;
    }
    kept.push(next);
  }
  return kept;
}

export function judgePostingPage(listing: Listing, page: Page, options?: PageCheckOptions): SourceCheck {
  const posting = jobPosting(page.html);
  const publishedAt = firstDate(posting?.datePosted) || listing.publishedAt;
  const checked = { ...listing, url: page.url, publishedAt };
  const sample = pageSample(page.html);
  if (CLOSED.test(sample) || /page not found|job not found/i.test(sample.slice(0, 400))) {
    return { active: false, recent: false, reason: "The source page says this posting is closed.", listing: checked };
  }
  const deadline = firstDate(posting?.validThrough);
  if (deadline !== "" && Date.parse(deadline) < Date.now()) {
    return { active: false, recent: false, reason: "The source page says the application deadline has passed.", listing: checked };
  }
  if (!pageShowsRole(sample, listing.title) && posting === undefined) {
    return { active: false, recent: false, reason: "The source page no longer shows this posting.", listing: checked };
  }
  const recent = postedRecently(publishedAt);
  if (recent === false) {
    if (options?.keepOlder === true) {
      return {
        active: true,
        recent: false,
        reason: "The source page is still open. The posting is older than 45 days.",
        listing: checked,
      };
    }
    return { active: false, recent: false, reason: "The posting is older than 45 days.", listing: checked };
  }
  const reason = recent === true
    ? "The source page is open and the posting is under 45 days old."
    : "The source page is open. It did not show a posting date.";
  return { active: true, recent: true, reason, listing: checked };
}

function held(listing: Listing, reason: string): SourceCheck {
  return { active: false, recent: false, reason, listing };
}

function postedRecently(iso: string): boolean | undefined {
  if (iso.trim() === "") return undefined;
  const posted = Date.parse(iso);
  if (Number.isNaN(posted)) return undefined;
  const age = Date.now() - posted;
  if (age < -2 * 24 * 60 * 60 * 1000) return undefined;
  return age <= RECENT_MS;
}

function pageSample(html: string): string {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  return plainText(`${title} ${html.slice(0, 12000)}`).slice(0, 2500);
}

function pageShowsRole(sample: string, title: string): boolean {
  const tokens = title.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length >= 4);
  if (tokens.length === 0) return sample.length > 200;
  return tokens.some((token) => sample.toLowerCase().includes(token));
}

function jobPosting(html: string): { datePosted: unknown; validThrough: unknown } | undefined {
  const found: { datePosted: unknown; validThrough: unknown }[] = [];
  for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collectPostings(JSON.parse(match[1] ?? ""), found);
    } catch {
      continue;
    }
  }
  return found[0];
}

function collectPostings(value: unknown, found: { datePosted: unknown; validThrough: unknown }[]): void {
  if (Array.isArray(value)) {
    for (const entry of value) collectPostings(entry, found);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const record = value as Record<string, unknown>;
  const type = record["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((entry) => String(entry).toLowerCase() === "jobposting")) {
    found.push({ datePosted: record.datePosted, validThrough: record.validThrough });
  }
  if (record["@graph"] !== undefined) collectPostings(record["@graph"], found);
}

function firstDate(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return new Date(value).toISOString();
  return "";
}

function companyApplicationUrl(html: string, base: string): string | undefined {
  for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const url = postingUrl(JSON.parse(match[1] ?? ""));
      if (url !== undefined && !aggregatorHost(url) && publicHttps(new URL(url, base).toString()) !== undefined) {
        return new URL(url, base).toString();
      }
    } catch {
      continue;
    }
  }
  for (const match of html.matchAll(/href=["'](https:\/\/[^"'#\s]+)["']/gi)) {
    const href = match[1];
    if (href === undefined || !ATS_HOST.test(hostname(href))) continue;
    if (aggregatorHost(href)) continue;
    return href;
  }
  return undefined;
}

function postingUrl(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const url = postingUrl(entry);
      if (url !== undefined) return url;
    }
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const type = record["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((entry) => String(entry).toLowerCase() === "jobposting") && typeof record.url === "string") {
    return record.url;
  }
  if (record["@graph"] !== undefined) return postingUrl(record["@graph"]);
  return undefined;
}

function hostIsBlocked(url: string): boolean {
  const host = hostname(url);
  return host !== "" && blockedHosts.has(host);
}

function rememberBlock(url: string): void {
  const host = hostname(url);
  if (host !== "") blockedHosts.add(host);
}

function aggregatorHost(url: string): boolean {
  const host = hostname(url);
  return AGGREGATORS.some((name) => host === name || host.endsWith(`.${name}`));
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

async function loadPage(start: string): Promise<Page | undefined> {
  let current = start;
  for (let hop = 0; hop < 4; hop += 1) {
    const parsed = publicHttps(current);
    if (parsed === undefined) return undefined;
    try {
      const response = await fetch(parsed, {
        headers: { accept: "text/html,application/xhtml+xml", "user-agent": "VictorCareerAgent/0.1" },
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 401 || response.status === 403 || response.status === 429) {
        rememberBlock(parsed.toString());
      }
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (location === null || location === "") return undefined;
        current = new URL(location, parsed).toString();
        continue;
      }
      const html = (await response.text()).slice(0, 500_000);
      return { status: response.status, url: parsed.toString(), html };
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function publicHttps(value: string): URL | undefined {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:") return undefined;
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return undefined;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || host === "::1") return undefined;
  const private172 = /^172\.(\d+)\./.exec(host);
  if (private172 !== null && Number(private172[1]) >= 16 && Number(private172[1]) <= 31) return undefined;
  return parsed;
}
