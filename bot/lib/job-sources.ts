import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Listing } from "./listings.js";

export type JobSource = {
  id: string;
  name: string;
  category: string;
  industries: string[];
  url: string;
  searchDomains: string[];
  searchMethod: string;
  frequencyHours: number;
  priority: "high" | "normal" | "low";
  enabled: boolean;
  requiredEmployer: string;
  note: string;
};

const PRIORITY_RANK = { high: 0, normal: 1, low: 2 };
const LOCAL_WASHINGTON = new Set([
  "washington_state_careers",
  "clallam_county",
  "city_of_sequim",
  "city_of_port_angeles",
]);
const DEDICATED_FEEDS = new Set(["remotive", "remote_ok", "we_work_remotely", "usajobs", "working_nomads"]);

const INDUSTRY_WORDS: Record<string, string[]> = {
  fraud: ["fraud"],
  investigations: ["investigat"],
  financial_crime: ["financial crime", "aml", "anti-money", "fraud"],
  compliance: ["compliance"],
  banking: ["bank"],
  credit_unions: ["credit union"],
  insurance: ["insurance"],
  healthcare: ["health", "pharmacy", "clinical"],
  fintech: ["fintech"],
  public_sector: ["government", "public sector", "federal", "county", "municipal"],
};

let cached: JobSource[] | undefined;

export function jobSources(): JobSource[] {
  if (cached === undefined) cached = parseJobSources(readFileSync(catalogPath(), "utf8"));
  return cached;
}

export function catalogPath(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "../config/job-sources.yaml");
}

/** Enabled public sources for this search. Disabled, manual, and login-only entries stay out. */
export function sourcesForSearch(query: string, location = ""): JobSource[] {
  const haystack = `${query} ${location}`.toLowerCase();
  return jobSources()
    .filter((source) => source.enabled && source.searchMethod === "public_web_search")
    .filter((source) => LOCAL_WASHINGTON.has(source.id) ? geographyMatches(source, location) : industryMatches(source, haystack))
    .sort((left, right) => PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority] || left.id.localeCompare(right.id));
}

export function pageSourcesForSearch(query: string, location = ""): JobSource[] {
  return sourcesForSearch(query, location).filter((source) => !DEDICATED_FEEDS.has(source.id));
}

export function listingsFromPage(source: JobSource, html: string, pageUrl: string): Listing[] {
  const found = [...jsonLdListings(source, html, pageUrl), ...anchorListings(source, html, pageUrl)];
  const seen = new Set<string>();
  const listings: Listing[] = [];
  for (const listing of found) {
    const key = listing.url.split("?")[0]?.toLowerCase() ?? listing.url;
    if (seen.has(key)) continue;
    seen.add(key);
    listings.push(listing);
  }
  return listings;
}

export function interpretSourcePage(
  source: JobSource,
  status: number,
  finalUrl: string,
  html: string,
): { ok: boolean; listings: Listing[]; error?: string } {
  if (status === 0 || status >= 400) {
    return { ok: false, listings: [], error: `${source.name} could not be read (${status || "no response"}).` };
  }
  if (isLoginUrl(finalUrl) || (isLoginWall(html) && !html.includes("JobPosting"))) {
    return { ok: false, listings: [], error: `${source.name} is behind a login. Victor did not bypass it.` };
  }
  return { ok: true, listings: listingsFromPage(source, html, finalUrl) };
}

export function parseJobSources(yaml: string): JobSource[] {
  const start = yaml.indexOf("\nsources:");
  const body = start === -1 ? "" : yaml.slice(start);
  const sources: JobSource[] = [];
  let current: Record<string, string | string[]> | undefined;
  let listKey = "";
  const commit = () => {
    if (current?.id === undefined || typeof current.id !== "string") return;
    sources.push(toSource(current));
  };
  for (const raw of body.split("\n")) {
    const line = raw.replace(/\s+#.*$/, "");
    if (/^ {2}- id:/.test(line)) {
      commit();
      current = { id: scalar(line.slice(line.indexOf("id:") + 3)) };
      listKey = "";
      continue;
    }
    if (current === undefined) continue;
    const item = line.match(/^ {4}- (.+)$/);
    if (item !== null && listKey !== "") {
      const list = current[listKey];
      if (Array.isArray(list)) list.push(scalar(item[1] ?? ""));
      continue;
    }
    const field = line.match(/^ {4}([a-z0-9_]+):\s*(.*)$/);
    if (field === null) continue;
    const key = field[1] ?? "";
    const value = field[2] ?? "";
    if (value === "" || value === "[]") {
      current[key] = [];
      listKey = value === "[]" ? "" : key;
      continue;
    }
    listKey = "";
    current[key] = scalar(value);
  }
  commit();
  return sources;
}

function toSource(record: Record<string, string | string[]>): JobSource {
  const priority = record.priority === "high" || record.priority === "low" ? record.priority : "normal";
  const hours = Number(record.frequency_hours);
  return {
    id: text(record.id),
    name: text(record.name),
    category: text(record.category),
    industries: list(record.industries),
    url: text(record.url),
    searchDomains: list(record.search_domains),
    searchMethod: text(record.search_method),
    frequencyHours: Number.isFinite(hours) && hours > 0 ? hours : 24,
    priority,
    enabled: record.enabled === "true",
    requiredEmployer: text(record.required_employer),
    note: text(record.note),
  };
}

function text(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function list(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value.filter((item) => item !== "");
  if (typeof value === "string" && value !== "") return [value];
  return [];
}

function scalar(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "null" || trimmed === "~" || trimmed === '""' || trimmed === "''") return "";
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function industryMatches(source: JobSource, haystack: string): boolean {
  if (source.industries.length === 0 || source.industries.includes("all")) return true;
  return source.industries.some((tag) => (INDUSTRY_WORDS[tag] ?? [tag.replaceAll("_", " ")]).some((word) => haystack.includes(word)));
}

function geographyMatches(source: JobSource, location: string): boolean {
  if (!LOCAL_WASHINGTON.has(source.id)) return true;
  return /\b(washington|wa|sequim|clallam|port angeles)\b/i.test(location);
}

function jsonLdListings(source: JobSource, html: string, pageUrl: string): Listing[] {
  const listings: Listing[] = [];
  for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collectPostings(JSON.parse(match[1] ?? ""), source, pageUrl, listings);
    } catch {
      continue;
    }
  }
  return listings;
}

function collectPostings(value: unknown, source: JobSource, pageUrl: string, listings: Listing[]): void {
  if (Array.isArray(value)) {
    for (const entry of value) collectPostings(entry, source, pageUrl, listings);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const record = value as Record<string, unknown>;
  const type = record["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((entry) => String(entry).toLowerCase() === "jobposting")) {
    const listing = postingListing(source, record, pageUrl);
    if (listing !== undefined) listings.push(listing);
  }
  if (record["@graph"] !== undefined) collectPostings(record["@graph"], source, pageUrl, listings);
}

function postingListing(source: JobSource, record: Record<string, unknown>, pageUrl: string): Listing | undefined {
  const title = typeof record.title === "string" ? record.title.trim() : "";
  const rawUrl = typeof record.url === "string" ? record.url : pageUrl;
  const url = allowedUrl(source, rawUrl, pageUrl);
  if (title === "" || url === undefined) return undefined;
  const hiring = record.hiringOrganization;
  const org = typeof hiring === "object" && hiring !== null && typeof (hiring as { name?: unknown }).name === "string"
    ? (hiring as { name: string }).name.trim()
    : "";
  const description = typeof record.description === "string" ? record.description : "";
  const posted = listing(source, title, url, org, description, typeof record.datePosted === "string" ? record.datePosted : "");
  const place = placeName(record.jobLocation);
  if (place !== "" && source.category !== "government") posted.location = place;
  return posted;
}

function placeName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    for (const entry of value) {
      const name = placeName(entry);
      if (name !== "") return name;
    }
    return "";
  }
  if (typeof value !== "object" || value === null) return "";
  const record = value as Record<string, unknown>;
  if (typeof record.addressCountry === "string" && record.addressCountry.trim() !== "") return record.addressCountry.trim();
  if (record.address !== undefined) return placeName(record.address);
  if (typeof record.name === "string") return record.name.trim();
  return "";
}

function anchorListings(source: JobSource, html: string, pageUrl: string): Listing[] {
  const listings: Listing[] = [];
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = match[1] ?? "";
    const title = match[2]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "";
    if (title.length < 8 || title.length > 140 || /^(home|jobs|search|sign in|log in|privacy|cookie|menu)\b/i.test(title)) continue;
    const url = allowedUrl(source, href, pageUrl);
    if (url === undefined || url === pageUrl) continue;
    listings.push(listing(source, title, url, "", "", ""));
  }
  return listings.slice(0, 30);
}

function listing(source: JobSource, title: string, url: string, company: string, description: string, publishedAt: string): Listing {
  const employer = source.requiredEmployer || (source.category === "employer" ? source.name : company);
  return {
    id: `${source.id}-${url}`,
    title,
    company: employer || "Unknown company",
    url,
    category: source.category,
    tags: source.industries.filter((tag) => tag !== "all"),
    location: source.category === "government" ? "United States" : "",
    salary: "",
    publishedAt,
    description: description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4500),
    source: source.name,
    ...(source.category === "government" ? { usFeed: true } : {}),
  };
}

function allowedUrl(source: JobSource, href: string, pageUrl: string): string | undefined {
  let url: URL;
  try {
    url = new URL(href, pageUrl);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:") return undefined;
  const host = url.hostname.toLowerCase();
  const domains = source.searchDomains.map((domain) => domain.toLowerCase());
  if (domains.length > 0 && !domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) return undefined;
  const path = sourcePath(source.url);
  if (path !== "/" && !url.pathname.startsWith(path)) return undefined;
  url.hash = "";
  return url.toString();
}

function sourcePath(value: string): string {
  try {
    const path = new URL(value).pathname;
    if (path === "/" || path === "") return "/";
    return path.endsWith("/") ? path.slice(0, -1) : path;
  } catch {
    return "/";
  }
}

function isLoginUrl(value: string): boolean {
  try {
    const path = new URL(value).pathname.toLowerCase();
    return path.includes("/login") || path.includes("/signin") || path.includes("/sign-in");
  } catch {
    return false;
  }
}

function isLoginWall(html: string): boolean {
  return /sign in to (see|view|continue)|log in to (see|view|continue)|captcha|access denied/i.test(html.slice(0, 8000));
}
