import assert from "node:assert/strict";
import test from "node:test";
import { profileGates, refusedTerms, yearlyFloor, yearlyMax } from "./screen.js";
import type { Listing } from "./listings.js";
import type { Profile } from "./store.js";

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    answers: [],
    ratings: [],
    scores: { R: 1, I: 4, A: 2, S: 3, E: 2, C: 5 },
    code: "CIS",
    letters: ["C", "I", "S"],
    families: [],
    onetTitles: [],
    resumeText: "Associate degree. Five years of operations work.",
    headline: "Operations coordinator",
    location: "Austin, Texas",
    workMode: "remote",
    yearsExperience: 5,
    incomeFloor: "$70,000",
    nonnegotiables: "nights, and no travel",
    ...overrides,
  };
}

function listing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: "1",
    title: "Operations coordinator",
    company: "Example",
    url: "https://example.com/jobs/1",
    category: "operations",
    tags: [],
    location: "Remote, United States",
    salary: "$80,000-$95,000",
    publishedAt: "2026-12-01T00:00:00.000Z",
    description: "Full-time remote role. Coordinate schedules and records.",
    source: "fixture",
    ...overrides,
  };
}

test("a yearly floor and a posted maximum parse as dollars", () => {
  assert.equal(yearlyFloor("at least $70,000"), 70000);
  assert.equal(yearlyMax("$55,000-$64,000"), 64000);
  assert.equal(yearlyMax("$28.00-$30.00 per hour"), 62400);
});

test("posted pay under the income floor is a gate", () => {
  const gates = profileGates(profile(), listing({ salary: "$50,000-$60,000", description: "Remote role. $50,000-$60,000." }));
  assert.match(gates.join(" "), /70,000/);
});

test("a remote profile drops an on-site requirement", () => {
  const gates = profileGates(profile(), listing({ description: "Must be located in the office five days a week.", location: "Seattle, Washington" }));
  assert.match(gates.join(" "), /on-site/);
});

test("a refused term in the questionnaire blocks the posting", () => {
  assert.ok(refusedTerms("nights, and no travel").includes("nights"));
  assert.ok(refusedTerms("nights, and no travel").includes("travel"));
  const gates = profileGates(profile(), listing({ description: "Remote role with required travel each month." }));
  assert.match(gates.join(" "), /travel/);
});

test("a required bachelor's degree is rejected when the resume does not show one", () => {
  const gates = profileGates(profile(), listing({ description: "Bachelor's degree required. Remote." }));
  assert.match(gates.join(" "), /bachelor/i);
  const allowed = profileGates(
    profile({ resumeText: "Bachelor of Arts. Five years of operations work." }),
    listing({ description: "Bachelor's degree required. Remote." }),
  );
  assert.equal(allowed.some((gate) => /bachelor/i.test(gate)), false);
});

test("a year minimum above the profile is a gate, and equivalent experience is not", () => {
  const hard = profileGates(profile({ yearsExperience: 2 }), listing({ description: "8+ years required. Remote." }));
  assert.match(hard.join(" "), /8 years/);
  const soft = profileGates(profile({ yearsExperience: 2 }), listing({ description: "8+ years preferred, or equivalent experience. Remote." }));
  assert.equal(soft.some((gate) => /years/.test(gate)), false);
});

test("an on-site profile keeps a posting in the named place", () => {
  const local = profileGates(
    profile({ workMode: "onsite", location: "Austin, Texas" }),
    listing({ description: "Must be located in Austin.", location: "Austin, Texas" }),
  );
  assert.equal(local.some((gate) => /location/.test(gate)), false);
  const elsewhere = profileGates(
    profile({ workMode: "onsite", location: "Austin, Texas" }),
    listing({ description: "Must live in Seattle.", location: "Seattle, Washington" }),
  );
  assert.match(elsewhere.join(" "), /location/);
});
