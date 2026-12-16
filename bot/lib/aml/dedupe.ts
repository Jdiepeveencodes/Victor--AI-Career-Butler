import type { Opening } from "./types.js";

export function dedupeOpenings(openings: Opening[]): Opening[] {
  const seen = new Set<string>();
  const kept: Opening[] = [];
  for (const opening of openings) {
    const key = dedupeKey(opening);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(opening);
  }
  return kept;
}

export function dedupeKey(opening: Opening): string {
  const employer = normalize(opening.employer);
  if (opening.requisitionId.trim() !== "") return `req:${employer}:${normalize(opening.requisitionId)}`;
  const url = canonicalUrl(opening.applicationUrl || opening.discoveryUrl);
  if (url !== "") return `url:${url}`;
  return `text:${employer}|${normalize(opening.title)}|${normalize(opening.location)}`;
}

export function canonicalUrl(value: string): string {
  try {
    const url = new URL(value);
    const gh = url.searchParams.get("gh_jid");
    if (gh !== null && gh !== "") return `${url.origin}${url.pathname}?gh_jid=${gh}`;
    return `${url.origin}${url.pathname}`.replace(/\/$/, "").toLowerCase();
  } catch {
    return "";
  }
}

export function normalize(value: string): string {
  return value.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}
