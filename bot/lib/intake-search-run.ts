/**
 * Live simulation: each intake persona searches and is scored the way Victor scores a profile.
 * Writes bot/lib/intake-search.snapshot.txt. Copy that file before a later run to compare periods.
 * Job boards change, so this file is a record of one run, not a lock the unit tests must match.
 */
import { writeFileSync } from "node:fs";
import { considerListings, intakeProfiles, rankCandidates } from "./intake-search.js";
import { fetchListings, type Listing } from "./listings.js";
import { openSourcePage } from "./verify.js";
import type { ScoredJob } from "./store.js";

type Row = {
  job: ScoredJob;
  offered: boolean;
};

async function boardFor(queries: string[], location: string): Promise<{ listings: Listing[]; errors: string[] }> {
  const errors: string[] = [];
  const listings: Listing[] = [];
  const seen = new Set<string>();
  for (const query of queries) {
    const feed = await fetchListings(query, { location });
    errors.push(...feed.errors);
    const short = considerListings(feed.listings, query);
    const pool = short.length > 0 ? short : feed.listings.slice(0, 30);
    for (const listing of pool) {
      if (seen.has(listing.id)) continue;
      seen.add(listing.id);
      listings.push(listing);
    }
  }
  return { listings, errors: [...new Set(errors)] };
}

function realisticHire(job: ScoredJob): boolean {
  return !job.gates.some((gate) => /year role|posted pay starts/i.test(gate));
}

async function topThree(ranked: ScoredJob[], listings: Listing[]): Promise<Row[]> {
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const rows: Row[] = [];
  const seen = new Set<string>();
  let fetches = 0;
  for (const job of ranked.filter(realisticHire)) {
    if (rows.length >= 3 || fetches >= 12) break;
    if (seen.has(job.id)) continue;
    seen.add(job.id);
    const listing = byId.get(job.id);
    if (listing === undefined) continue;
    fetches += 1;
    const check = await openSourcePage(listing);
    if (!check.active || !check.recent) continue;
    rows.push({ job: { ...job, url: check.listing.url }, offered: job.passed });
  }
  return rows;
}

function lineFor(index: number, row: Row): string[] {
  const job = row.job;
  const status = row.offered ? "Victor would offer this" : "Held back";
  const gates = job.gates.length > 0 ? job.gates.join(" ") : "Cleared the fit bar.";
  return [
    `${index}. ${job.title} — ${job.company}`,
    `   ${status}. Composite ${job.breakdown.composite}. Interview probability ${job.breakdown.interviewProbability}.`,
    `   ${job.location || "Location not listed"} | ${job.salary || "Pay not listed"} | ${job.source} | ${job.publishedAt || "date not listed"}`,
    `   ${job.url}`,
    `   ${gates}`,
  ];
}

async function main(): Promise<void> {
  const stamp = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date());
  const lines: string[] = [
    "Victor intake search simulation",
    `Run: ${stamp} (America/Los_Angeles)`,
    "Each person is scored with scoreListing and profileGates, the same path as match_jobs.",
    "Search phrases are words from that person's interview. A posting is offered only when it clears the fit bar, the title level and starting pay fit the paid years, and its source page is still open and under 45 days old.",
    "Titles such as senior, manager, and director, and starting pay above the ceiling for those years, are left off the list.",
    "When fewer than three realistic postings clear the bar, the next realistic scores are listed as held back.",
    "Recreate with: node node_modules/tsx/dist/cli.mjs bot/lib/intake-search-run.ts",
    "Copy this file before a later run if you want to compare two periods. The unit tests do not require these live postings to stay the same.",
    "",
  ];
  for (const { persona, profile, queries } of intakeProfiles()) {
    process.stdout.write(`${persona.id}...\n`);
    const { listings, errors } = await boardFor(queries, persona.location);
    const ranked = rankCandidates(profile, listings);
    const top = await topThree(ranked, listings);
    const offered = top.filter((row) => row.offered).length;
    lines.push("=".repeat(72));
    lines.push(`${persona.name} (${persona.id})`);
    lines.push(`${persona.industry} | ${profile.code} | ${persona.yearsExperience} paid years | ${persona.workMode} | ${persona.location}`);
    lines.push(`Queries: ${queries.join("; ")}`);
    lines.push(`Considered: ${ranked.length}. Offered in this top three: ${offered}.`);
    if (errors.length > 0) lines.push(`Feed notes: ${errors.slice(0, 4).join(" ")}`);
    if (top.length === 0) lines.push("No postings came back for these queries.");
    top.forEach((row, index) => lines.push(...lineFor(index + 1, row)));
    lines.push("");
  }
  const output = lines.join("\n");
  writeFileSync(new URL("./intake-search.snapshot.txt", import.meta.url), output);
  process.stdout.write(output);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
