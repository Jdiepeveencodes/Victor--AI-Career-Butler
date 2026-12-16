import { catalogListings } from "./discover.js";

export type Listing = {
  id: string;
  title: string;
  company: string;
  url: string;
  category: string;
  tags: string[];
  location: string;
  salary: string;
  publishedAt: string;
  description: string;
  source: string;
  /** True when the feed itself was limited to the United States, even if the city line omits the country. */
  usFeed?: boolean;
};

const FEED_URL = "https://jobicy.com/api/v2/remote-jobs";

const INDUSTRIES: { slug: string; words: string[] }[] = [
  { slug: "design-multimedia", words: ["designer", "design", "ux", "ui", "graphic", "animator", "creative"] },
  { slug: "copywriting", words: ["writer", "writing", "editor", "copy", "content"] },
  { slug: "data-science", words: ["data", "analyst", "analytics", "scientist"] },
  { slug: "devops-sysadmin", words: ["devops", "sre", "infrastructure", "sysadmin"] },
  { slug: "engineering", words: ["software", "developer", "engineer", "frontend", "backend"] },
  { slug: "marketing", words: ["marketing", "growth", "seo"] },
  { slug: "sales", words: ["sales", "account executive"] },
  { slug: "business", words: ["business development", "partnerships"] },
  { slug: "customer-support", words: ["support", "customer success", "customer"] },
  { slug: "accounting", words: ["accountant", "accounting", "payroll", "bookkeep"] },
  { slug: "finance", words: ["finance", "financial"] },
  { slug: "hr", words: ["recruiter", "recruiting", "talent"] },
  { slug: "product", words: ["product", "operations", "program"] },
];

export function industrySlug(query: string): string | undefined {
  const haystack = query.toLowerCase();
  return INDUSTRIES.find((entry) => entry.words.some((word) => haystack.includes(word)))?.slug;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function salaryText(record: Record<string, unknown>): string {
  const min = typeof record.salaryMin === "number" ? record.salaryMin : undefined;
  const max = typeof record.salaryMax === "number" ? record.salaryMax : undefined;
  const currency = asString(record.salaryCurrency);
  const period = asString(record.salaryPeriod);
  if (min === undefined && max === undefined) return "";
  const range = min !== undefined && max !== undefined ? `${min}-${max}` : `${min ?? max}`;
  return [range, currency, period].filter((part) => part !== "").join(" ");
}

function readListing(value: unknown): Listing | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const id = record.id;
  const title = asString(record.jobTitle).trim();
  const url = asString(record.url).trim();
  if ((typeof id !== "number" && typeof id !== "string") || title === "" || url === "") {
    return undefined;
  }
  const industry = Array.isArray(record.jobIndustry)
    ? record.jobIndustry.filter((tag): tag is string => typeof tag === "string")
    : [];
  const levels = Array.isArray(record.jobLevel)
    ? record.jobLevel.filter((tag): tag is string => typeof tag === "string")
    : [];
  return {
    id: String(id),
    title,
    company: asString(record.companyName).trim() || "Unknown company",
    url,
    category: industry.join(", "),
    tags: levels,
    location: asString(record.jobGeo).trim(),
    salary: salaryText(record),
    publishedAt: asString(record.pubDate).trim(),
    description: plainText(asString(record.jobDescription)).slice(0, 4500),
    source: "Jobicy",
  };
}

const BLOCKED_REGION = /\b(canada|united kingdom|europe|emea|australia|india|germany|france|latam|latin america|africa|asia)\b/i;
const OPEN_REGION = /\b(anywhere|worldwide|global|north america)\b/i;
const US_REGION = /\b(usa|u\.s\.a\.|u\.s\.|united states|us)\b/i;
const CACHE_MS = 20 * 60 * 1000;
const FEED_HEADERS = {
  accept: "application/json",
  "user-agent": "VictorCareerAgent/0.1",
};

const feedCache = new Map<string, { at: number; listings: Listing[] }>();

/**
 * A US applicant can take a posting in the United States, or a remote posting
 * open to anywhere, worldwide, or North America. A posting limited to another country is out.
 */
export function isUsListing(location: string): boolean {
  const text = location.trim();
  if (text === "") return false;
  if (US_REGION.test(text)) return true;
  if (!OPEN_REGION.test(text)) return false;
  if (BLOCKED_REGION.test(text) && !/\b(usa|u\.s\.|united states|north america)\b/i.test(text)) return false;
  return true;
}

export async function fetchListings(query: string, options?: { location?: string }): Promise<{ listings: Listing[]; errors: string[] }> {
  const settled = await Promise.allSettled([
    jobicyListings(query),
    remotiveListings(query),
    cached("remoteok", remoteOkListings),
    cached("himalayas", himalayasListings),
    weWorkRemotelyListings(query),
    usaJobsListings(query),
  ]);
  const errors: string[] = [];
  const merged: Listing[] = [];
  for (const result of settled) {
    if (result.status === "fulfilled") merged.push(...result.value);
    else errors.push(result.reason instanceof Error ? result.reason.message : "A job board request failed.");
  }
  try {
    const catalog = await catalogListings(query, options?.location ?? "");
    merged.push(...catalog.listings);
    errors.push(...catalog.errors);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "A catalog source failed.");
  }
  if (merged.length === 0 && errors.length > 0 && settled.every((result) => result.status === "rejected")) {
    throw new Error(errors[0] ?? "Every job board request failed.");
  }
  const listings = dedupe(merged.filter((listing) => (listing.usFeed === true || isUsListing(listing.location)) && matchesQuery(listing, query)))
    .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
    .slice(0, 80);
  return { listings, errors };
}

function matchesQuery(listing: Listing, query: string): boolean {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !["with", "from", "that", "this", "your", "jobs", "role"].includes(token));
  if (tokens.length === 0) return true;
  const haystack = `${listing.title} ${listing.category} ${listing.tags.join(" ")}`.toLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

function dedupe(listings: Listing[]): Listing[] {
  const seen = new Set<string>();
  const unique: Listing[] = [];
  for (const listing of listings) {
    const urlKey = listing.url.split("?")[0]?.toLowerCase() ?? listing.url;
    const titleKey = `${listing.company}|${listing.title}`.toLowerCase();
    if (seen.has(urlKey) || seen.has(titleKey)) continue;
    seen.add(urlKey);
    seen.add(titleKey);
    unique.push(listing);
  }
  return unique;
}

async function cached(key: string, load: () => Promise<Listing[]>): Promise<Listing[]> {
  const hit = feedCache.get(key);
  if (hit !== undefined && Date.now() - hit.at < CACHE_MS) return hit.listings;
  const listings = await load();
  feedCache.set(key, { at: Date.now(), listings });
  return listings;
}

async function readJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: FEED_HEADERS, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${new URL(url).hostname} responded ${response.status}.`);
  return response.json() as Promise<unknown>;
}

async function jobicyListings(query: string): Promise<Listing[]> {
  const industry = industrySlug(query);
  const body = await readJson(jobicyUrl(industry));
  if (typeof body !== "object" || body === null || !Array.isArray((body as { jobs?: unknown }).jobs)) {
    throw new Error("Jobicy returned an unexpected payload.");
  }
  const listings: Listing[] = [];
  for (const job of (body as { jobs: unknown[] }).jobs) {
    const listing = readListing(job);
    if (listing !== undefined) listings.push(listing);
  }
  return listings;
}

function jobicyUrl(industry: string | undefined): string {
  const url = new URL(FEED_URL);
  url.searchParams.set("count", "50");
  url.searchParams.set("geo", "usa");
  if (industry !== undefined) url.searchParams.set("industry", industry);
  return url.toString();
}

async function remotiveListings(query: string): Promise<Listing[]> {
  const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(query)}`;
  const body = await readJson(url);
  const jobs = typeof body === "object" && body !== null ? (body as { jobs?: unknown }).jobs : undefined;
  if (!Array.isArray(jobs)) throw new Error("Remotive returned an unexpected payload.");
  const listings: Listing[] = [];
  for (const job of jobs.slice(0, 40)) {
    const listing = readRemotive(job);
    if (listing !== undefined) listings.push(listing);
  }
  return listings;
}

function readRemotive(value: unknown): Listing | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const title = asString(record.title).trim();
  const url = asString(record.url).trim();
  if (title === "" || url === "") return undefined;
  const tags = Array.isArray(record.tags) ? record.tags.filter((tag): tag is string => typeof tag === "string") : [];
  const salary = asString(record.salary).trim();
  return {
    id: `remotive-${asString(record.id) || url}`,
    title,
    company: asString(record.company_name).trim() || "Unknown company",
    url,
    category: asString(record.category).trim(),
    tags,
    location: asString(record.candidate_required_location).trim(),
    salary,
    publishedAt: asString(record.publication_date).trim(),
    description: plainText(asString(record.description)).slice(0, 4500),
    source: "Remotive",
  };
}

async function remoteOkListings(): Promise<Listing[]> {
  const body = await readJson("https://remoteok.com/api");
  if (!Array.isArray(body)) throw new Error("Remote OK returned an unexpected payload.");
  const listings: Listing[] = [];
  for (const job of body) {
    const listing = readRemoteOk(job);
    if (listing !== undefined) listings.push(listing);
  }
  return listings;
}

function readRemoteOk(value: unknown): Listing | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const title = asString(record.position).trim();
  const url = asString(record.url).trim();
  if (title === "" || url === "") return undefined;
  const tags = Array.isArray(record.tags) ? record.tags.filter((tag): tag is string => typeof tag === "string") : [];
  const min = typeof record.salary_min === "number" ? record.salary_min : undefined;
  const max = typeof record.salary_max === "number" ? record.salary_max : undefined;
  const salary = min !== undefined || max !== undefined ? [min, max].filter((part) => part !== undefined).join("-") : "";
  return {
    id: `remoteok-${asString(record.id) || url}`,
    title,
    company: asString(record.company).trim() || "Unknown company",
    url,
    category: tags[0] ?? "",
    tags,
    location: asString(record.location).trim(),
    salary,
    publishedAt: asString(record.date).trim(),
    description: plainText(asString(record.description)).slice(0, 4500),
    source: "Remote OK",
  };
}

async function himalayasListings(): Promise<Listing[]> {
  const listings: Listing[] = [];
  let cursor = "";
  for (let page = 0; page < 2; page += 1) {
    const url = new URL("https://himalayas.app/jobs/api");
    url.searchParams.set("limit", "50");
    if (cursor !== "") url.searchParams.set("cursor", cursor);
    const body = await readJson(url.toString());
    if (typeof body !== "object" || body === null || !Array.isArray((body as { jobs?: unknown }).jobs)) {
      throw new Error("Himalayas returned an unexpected payload.");
    }
    const record = body as { jobs: unknown[]; nextCursor?: unknown };
    for (const job of record.jobs) {
      const listing = readHimalayas(job);
      if (listing !== undefined) listings.push(listing);
    }
    cursor = typeof record.nextCursor === "string" ? record.nextCursor : "";
    if (cursor === "") break;
  }
  return listings;
}

function readHimalayas(value: unknown): Listing | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const title = asString(record.title).trim();
  const url = asString(record.applicationLink).trim();
  if (title === "" || url === "") return undefined;
  const expiry = epochIso(record.expiryDate);
  if (expiry !== "" && Date.parse(expiry) < Date.now()) return undefined;
  const places = Array.isArray(record.locationRestrictions)
    ? record.locationRestrictions.filter((place): place is string => typeof place === "string")
    : [];
  const location = himalayasLocation(places);
  const categories = Array.isArray(record.categories)
    ? record.categories.filter((tag): tag is string => typeof tag === "string")
    : [];
  return {
    id: `himalayas-${asString(record.guid) || url}`,
    title,
    company: asString(record.companyName).trim() || "Unknown company",
    url,
    category: categories[0] ?? "",
    tags: categories,
    location,
    salary: numberRange(record.minSalary, record.maxSalary, asString(record.currency), asString(record.salaryPeriod)),
    publishedAt: epochIso(record.pubDate),
    description: plainText(asString(record.description)).slice(0, 4500),
    source: "Himalayas",
  };
}

function himalayasLocation(places: string[]): string {
  if (places.length === 0) return "Worldwide";
  const unitedStates = places.some((place) => /\b(united states|usa)\b/i.test(place));
  if (!unitedStates) return places.slice(0, 4).join(", ");
  return places.length === 1 ? "United States" : "United States and other countries";
}

function asAmount(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function numberRange(minValue: unknown, maxValue: unknown, currency: string, period: string): string {
  const min = asAmount(minValue);
  const max = asAmount(maxValue);
  if (min === undefined && max === undefined) return "";
  const range = min !== undefined && max !== undefined ? `${min}-${max}` : `${min ?? max}`;
  return [range, currency, period].filter((part) => part !== "").join(" ");
}

function epochIso(value: unknown): string {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 1_000_000_000) return "";
  const milliseconds = number > 10_000_000_000 ? number : number * 1000;
  return new Date(milliseconds).toISOString();
}

const WWR_FEEDS: { feed: string; words: string[] }[] = [
  { feed: "remote-design-jobs", words: ["design", "designer", "ux", "ui", "graphic"] },
  { feed: "remote-programming-jobs", words: ["software", "developer", "engineer", "frontend", "backend", "data", "devops"] },
  { feed: "remote-product-jobs", words: ["product", "program"] },
  { feed: "remote-marketing-jobs", words: ["marketing", "growth", "content", "brand", "seo"] },
  { feed: "remote-sales-and-business-jobs", words: ["sales", "business", "account", "partnership"] },
  { feed: "remote-management-and-finance-jobs", words: ["finance", "accounting", "operations"] },
  { feed: "remote-customer-support-jobs", words: ["support", "success", "customer"] },
  { feed: "remote-copywriting-jobs", words: ["writer", "copy", "editor"] },
];

async function weWorkRemotelyListings(query: string): Promise<Listing[]> {
  const haystack = query.toLowerCase();
  const feeds = WWR_FEEDS.filter((entry) => entry.words.some((word) => haystack.includes(word))).slice(0, 2);
  if (feeds.length === 0) return [];
  const batches = await Promise.all(feeds.map((entry) => cached(`wwr:${entry.feed}`, () => wwrFeed(entry.feed))));
  return batches.flat();
}

async function wwrFeed(feed: string): Promise<Listing[]> {
  const response = await fetch(`https://weworkremotely.com/categories/${feed}.rss`, {
    headers: { accept: "application/rss+xml", "user-agent": "VictorCareerAgent/0.1" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`We Work Remotely responded ${response.status}.`);
  const xml = await response.text();
  const listings: Listing[] = [];
  for (const chunk of xml.split(/<item>/i).slice(1)) {
    const listing = readWwr(chunk.split(/<\/item>/i)[0] ?? "");
    if (listing !== undefined) listings.push(listing);
  }
  return listings;
}

function rssTag(chunk: string, name: string): string {
  const cdata = chunk.match(new RegExp(`<${name}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`, "i"));
  const raw = cdata?.[1] ?? chunk.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";
  return decodeBasic(raw).trim();
}

function decodeBasic(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function readWwr(chunk: string): Listing | undefined {
  const link = rssTag(chunk, "link");
  const heading = rssTag(chunk, "title");
  if (link === "" || heading === "") return undefined;
  const splitAt = heading.indexOf(": ");
  const company = splitAt > 0 ? heading.slice(0, splitAt).trim() : "Unknown company";
  const title = splitAt > 0 ? heading.slice(splitAt + 2).trim() : heading;
  const description = plainText(rssTag(chunk, "description")).slice(0, 4500);
  const headquarters = description.match(/headquarters:\s*([^\n]{0,80})/i)?.[1]?.trim() ?? "";
  const location = [rssTag(chunk, "region"), rssTag(chunk, "country"), headquarters].filter((part) => part !== "").join(", ");
  return {
    id: `wwr-${link}`,
    title,
    company,
    url: link,
    category: rssTag(chunk, "category"),
    tags: rssTag(chunk, "skills").split(/,| and /i).map((tag) => tag.trim()).filter((tag) => tag !== ""),
    location,
    salary: "",
    publishedAt: rssTag(chunk, "pubDate"),
    description,
    source: "We Work Remotely",
  };
}

async function usaJobsListings(query: string): Promise<Listing[]> {
  const key = process.env.USAJOBS_API_KEY?.trim() ?? "";
  const email = process.env.USAJOBS_EMAIL?.trim() ?? "";
  if (key === "" && email === "") return [];
  if (key === "" || email === "") throw new Error("USAJobs needs both USAJOBS_API_KEY and USAJOBS_EMAIL.");
  const url = new URL("https://data.usajobs.gov/api/search");
  url.searchParams.set("Keyword", query);
  url.searchParams.set("ResultsPerPage", "25");
  let body: unknown;
  try {
    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        "user-agent": email,
        "authorization-key": key,
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`USAJobs responded ${response.status}.`);
    body = await response.json();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("USAJobs responded")) throw error;
    throw new Error("USAJobs request failed.");
  }
  const search = typeof body === "object" && body !== null ? (body as { SearchResult?: unknown }).SearchResult : undefined;
  const items = typeof search === "object" && search !== null ? (search as { SearchResultItems?: unknown }).SearchResultItems : undefined;
  if (!Array.isArray(items)) throw new Error("USAJobs returned an unexpected payload.");
  const listings: Listing[] = [];
  for (const job of items) {
    const listing = readUsaJob(job);
    if (listing !== undefined) listings.push(listing);
  }
  return listings;
}

function readUsaJob(value: unknown): Listing | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const descriptor = (value as { MatchedObjectDescriptor?: unknown }).MatchedObjectDescriptor;
  if (typeof descriptor !== "object" || descriptor === null) return undefined;
  const record = descriptor as Record<string, unknown>;
  const title = asString(record.PositionTitle).trim();
  const url = asString(record.PositionURI).trim();
  if (title === "" || url === "") return undefined;
  const closes = asString(record.ApplicationCloseDate).trim();
  if (closes !== "" && Date.parse(closes) < Date.now()) return undefined;
  const details = userAreaDetails(record.UserArea);
  const summary = asString(details.JobSummary).trim() || asString(record.QualificationSummary).trim();
  return {
    id: `usajobs-${asString((value as { MatchedObjectId?: unknown }).MatchedObjectId) || url}`,
    title,
    company: asString(record.OrganizationName).trim() || asString(record.DepartmentName).trim() || "US federal agency",
    url,
    category: asString(details.JobCategory).trim(),
    tags: [],
    location: asString(record.PositionLocationDisplay).trim() || "United States",
    salary: remuneration(record.PositionRemuneration),
    publishedAt: asString(record.PublicationStartDate).trim(),
    description: plainText(summary).slice(0, 4500),
    source: "USAJobs",
    usFeed: true,
  };
}

function userAreaDetails(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) return {};
  const details = (value as { Details?: unknown }).Details;
  return typeof details === "object" && details !== null ? (details as Record<string, unknown>) : {};
}

function remuneration(value: unknown): string {
  if (!Array.isArray(value) || typeof value[0] !== "object" || value[0] === null) return "";
  const pay = value[0] as Record<string, unknown>;
  return numberRange(pay.MinimumRange, pay.MaximumRange, "USD", asString(pay.RateIntervalCode));
}

export async function onetTitles(keyword: string): Promise<string[]> {
  const username = process.env.ONET_USERNAME;
  const password = process.env.ONET_PASSWORD;
  if (!username || !password || keyword.trim() === "") return [];
  const url = `https://services.onetcenter.org/ws/online/search?keyword=${encodeURIComponent(keyword)}&end=3`;
  try {
    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return [];
    const body: unknown = await response.json();
    return readOnetTitles(body).slice(0, 3);
  } catch {
    return [];
  }
}

function readOnetTitles(body: unknown): string[] {
  const titles: string[] = [];
  const visit = (value: unknown): void => {
    if (titles.length >= 3 || value === null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry);
      return;
    }
    const record = value as Record<string, unknown>;
    if (typeof record.title === "string" && record.title.trim() !== "") {
      titles.push(record.title.trim());
    }
    for (const entry of Object.values(record)) visit(entry);
  };
  visit(body);
  return [...new Set(titles)];
}
