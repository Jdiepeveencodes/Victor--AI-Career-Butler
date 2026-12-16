import assert from "node:assert/strict";
import test from "node:test";
import { greenhousePublication } from "./dates.js";
import { dedupeOpenings } from "./dedupe.js";
import { hardFilter, payDecision } from "./filters.js";
import type { Opening } from "./types.js";

const NOW = new Date("2026-12-01T20:00:00.000Z");

function opening(overrides: Partial<Opening> = {}): Opening {
  return {
    id: "fixture1",
    employer: "Example Health",
    title: "Fraud Investigator",
    requisitionId: "REQ-1",
    pathway: "fraud",
    discoveryUrl: "https://remotive.com/remote-jobs/fraud-1",
    applicationUrl: "https://boards.greenhouse.io/example/jobs/1",
    verificationUrl: "https://boards.greenhouse.io/example/jobs/1",
    description:
      "Full-time permanent remote role in the United States. Investigate fraud, escalate identity discrepancies, and document the decision. $80,000-$95,000.",
    location: "Remote, United States",
    commitment: "Full-time",
    salaryText: "$80,000-$95,000",
    publishedAt: "2026-11-28T15:00:00.000Z",
    publishedEvidence: "first_published",
    updatedAt: "2026-12-01T15:00:00.000Z",
    crawledAt: "2026-12-01T18:00:00.000Z",
    firstSeenAt: "2026-12-01T18:00:00.000Z",
    checkedAt: "2026-12-01T18:00:00.000Z",
    source: "fixture",
    directEmployerLink: true,
    active: true,
    activeEvidence: "The source page is open.",
    rejectionReason: "",
    ...overrides,
  };
}

test("duplicate cross-post keeps one requisition", () => {
  const first = opening({ discoveryUrl: "https://remotive.com/a" });
  const second = opening({ id: "fixture2", discoveryUrl: "https://indeed.com/a", source: "Indeed" });
  assert.equal(dedupeOpenings([first, second]).length, 1);
});

test("closed employer page is rejected", () => {
  const result = hardFilter(opening({ active: false, activeEvidence: "The employer page is closed." }), undefined, NOW);
  assert.equal(result.pass, false);
  assert.match(result.reason, /closed/);
});

test("an ATS update is not the posting date", () => {
  const missing = greenhousePublication({ first_published: "", updated_at: "2026-12-01T15:00:00.000Z" }, "2026-12-01T18:00:00.000Z");
  assert.equal(missing.publishedAt, "");
  assert.equal(missing.publishedEvidence, "first-seen");
  assert.equal(missing.updatedAt, "2026-12-01T15:00:00.000Z");
  const published = greenhousePublication(
    { first_published: "2026-11-20T15:00:00.000Z", updated_at: "2026-12-01T15:00:00.000Z" },
    "2026-12-01T18:00:00.000Z",
  );
  assert.equal(published.publishedAt, "2026-11-20T15:00:00.000Z");
  assert.notEqual(published.publishedAt, published.updatedAt);
});

test("Washington exclusion is rejected and silence stays unconfirmed", () => {
  const excluded = hardFilter(
    opening({ description: "Full-time permanent remote role. Must be located in Texas. $80,000-$95,000." }),
    undefined,
    NOW,
  );
  assert.equal(excluded.pass, false);
  assert.match(excluded.reason, /Washington|another state/);
  const silent = hardFilter(opening(), undefined, NOW);
  assert.equal(silent.pass, true);
  assert.match(silent.washington, /unconfirmed/);
});

test("bridge pay range uses the lower floor", () => {
  const body =
    "Full-time permanent remote in the United States. Review claim files for discrepancies, document the findings, and make an escalation decision.";
  const allowed = hardFilter(
    opening({
      title: "Claims Investigator",
      pathway: "bridge",
      description: `${body} $48,000-$56,000.`,
      salaryText: "$48,000-$56,000",
    }),
    undefined,
    NOW,
  );
  assert.equal(allowed.pass, true);
  assert.match(allowed.payFlag, /minimum must be confirmed/);
  const rejected = hardFilter(
    opening({
      title: "Claims Investigator",
      pathway: "bridge",
      description: `${body} $48,000-$52,000.`,
      salaryText: "$48,000-$52,000",
    }),
    undefined,
    NOW,
  );
  assert.equal(rejected.pass, false);
  assert.match(rejected.reason, /\$50,000/);
});

test("a mandatory bachelor's degree is rejected and a preferred one is flagged", () => {
  const required = hardFilter(opening({ description: `${opening().description} Bachelor's degree required.` }), undefined, NOW);
  assert.equal(required.pass, false);
  assert.match(required.reason, /bachelor/i);
  const preferred = hardFilter(opening({ description: `${opening().description} Bachelor's degree preferred.` }), undefined, NOW);
  assert.equal(preferred.pass, true);
  assert.match(preferred.flags.join(" "), /preferred/);
});

test("an already-submitted Topstep requisition is rejected", () => {
  const result = hardFilter(opening({ employer: "Topstep", title: "Fraud Investigator", requisitionId: "TS-22" }), undefined, NOW);
  assert.equal(result.pass, false);
  assert.match(result.reason, /already submitted/);
});

test("the Figure Lending requisition keeps its hourly exception", () => {
  const result = payDecision(
    opening({
      employer: "Figure Lending",
      title: "Financial Crimes Associate",
      requisitionId: "8873056002",
      pathway: "aml",
      salaryText: "$28.46-$42.69/hour",
    }),
    "aml",
  );
  assert.equal(result.ok, true);
  assert.match(result.flag, /8873056002/);
  assert.match(result.range, /28\.46/);
});
