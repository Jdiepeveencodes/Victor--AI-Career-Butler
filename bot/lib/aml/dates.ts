import type { PublishedEvidence } from "./types.js";

/** Greenhouse `updated_at` is an ATS edit. Only `first_published` is the posting date. */
export function greenhousePublication(job: { first_published?: unknown; updated_at?: unknown }, crawledAt: string): {
  publishedAt: string;
  publishedEvidence: PublishedEvidence;
  updatedAt: string;
  crawledAt: string;
  firstSeenAt: string;
} {
  const updatedAt = typeof job.updated_at === "string" ? job.updated_at : "";
  const first = typeof job.first_published === "string" ? job.first_published.trim() : "";
  if (first !== "") {
    return { publishedAt: first, publishedEvidence: "first_published", updatedAt, crawledAt, firstSeenAt: crawledAt };
  }
  return { publishedAt: "", publishedEvidence: "first-seen", updatedAt, crawledAt, firstSeenAt: crawledAt };
}

export function calendarAgeDays(publishedAt: string, now: Date): number | null {
  if (publishedAt.trim() === "") return null;
  const posted = Date.parse(publishedAt);
  if (Number.isNaN(posted)) return null;
  const start = Date.parse(`${laDay(new Date(posted))}T00:00:00-08:00`);
  const end = Date.parse(`${laDay(now)}T00:00:00-08:00`);
  return Math.round((end - start) / 86_400_000);
}

export function laDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(date);
}

export function monthsBetween(start: string, end: string): number | null {
  const from = Date.parse(start);
  const to = Date.parse(end);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return null;
  const a = new Date(from);
  const b = new Date(to);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}
