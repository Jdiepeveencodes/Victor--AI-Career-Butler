import { interpretSourcePage, pageSourcesForSearch, type JobSource } from "./job-sources.js";
import { plainText, type Listing } from "./listings.js";

const PAGE_LIMIT = 6;
const PAGE_TIMEOUT_MS = 8000;
const CACHE_MS = 20 * 60 * 1000;
const attempts = new Map<string, { at: number; ok: boolean }>();
const nomadCache: { at: number; listings: Listing[] } = { at: 0, listings: [] };

export async function catalogListings(query: string, location = ""): Promise<{ listings: Listing[]; errors: string[] }> {
  const listings: Listing[] = [];
  const errors: string[] = [];
  try {
    listings.push(...(await workingNomads()));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Working Nomads could not be read.");
  }
  const due = takeDueSources(query, location, Date.now());
  const results = await pool(due, 3, (source) => readSource(source));
  for (const result of results) {
    if (result.error !== undefined) errors.push(result.error);
    listings.push(...result.listings);
  }
  return { listings, errors };
}

export function takeDueSources(query: string, location: string, now: number): JobSource[] {
  const due = pageSourcesForSearch(query, location).filter((source) => {
    const previous = attempts.get(source.id);
    if (previous === undefined) return true;
    const wait = previous.ok ? source.frequencyHours * 60 * 60 * 1000 : Math.min(source.frequencyHours * 60 * 60 * 1000, 4 * 60 * 60 * 1000);
    return now - previous.at >= wait;
  });
  const picked = due.slice(0, PAGE_LIMIT);
  for (const source of picked) attempts.set(source.id, { at: now, ok: false });
  return picked;
}

export function resetDiscoveryForTests(): void {
  attempts.clear();
  nomadCache.at = 0;
  nomadCache.listings = [];
}

async function readSource(source: JobSource): Promise<{ listings: Listing[]; error?: string }> {
  try {
    const response = await fetch(source.url, {
      headers: { accept: "text/html", "user-agent": "VictorCareerAgent/0.1" },
      redirect: "follow",
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });
    const html = await response.text();
    const result = interpretSourcePage(source, response.status, response.url || source.url, html);
    if (result.ok) attempts.set(source.id, { at: Date.now(), ok: true });
    return result;
  } catch (error) {
    return { listings: [], error: error instanceof Error ? `${source.name} could not be read.` : `${source.name} could not be read.` };
  }
}

async function workingNomads(): Promise<Listing[]> {
  if (Date.now() - nomadCache.at < CACHE_MS && nomadCache.listings.length > 0) return nomadCache.listings;
  const response = await fetch("https://www.workingnomads.com/api/exposed_jobs", {
    headers: { accept: "application/json", "user-agent": "VictorCareerAgent/0.1" },
    redirect: "follow",
    signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Working Nomads responded ${response.status}.`);
  const body: unknown = await response.json();
  if (!Array.isArray(body)) throw new Error("Working Nomads returned an unexpected payload.");
  const listings = body.flatMap((job) => {
    const listing = readNomad(job);
    return listing === undefined ? [] : [listing];
  });
  nomadCache.at = Date.now();
  nomadCache.listings = listings;
  return listings;
}

function readNomad(value: unknown): Listing | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  const url = typeof record.url === "string" ? record.url.trim() : "";
  if (title === "" || url === "") return undefined;
  const tags = typeof record.tags === "string"
    ? record.tags.split(",").map((tag) => tag.trim()).filter((tag) => tag !== "")
    : [];
  return {
    id: `working-nomads-${url}`,
    title,
    company: typeof record.company_name === "string" && record.company_name.trim() !== "" ? record.company_name.trim() : "Unknown company",
    url,
    category: typeof record.category_name === "string" ? record.category_name.trim() : "",
    tags,
    location: typeof record.location === "string" ? record.location.trim() : "",
    salary: "",
    publishedAt: typeof record.pub_date === "string" ? record.pub_date.trim() : "",
    description: plainText(typeof record.description === "string" ? record.description : "").slice(0, 4500),
    source: "Working Nomads",
  };
}

async function pool<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      const item = items[index];
      if (item !== undefined) results[index] = await task(item);
    }
  });
  await Promise.all(workers);
  return results;
}
