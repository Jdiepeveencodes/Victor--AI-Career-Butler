import assert from "node:assert/strict";
import test from "node:test";
import { considerListings, profileFromPersona, queriesFor, rankCandidates, resumeFromInterview } from "./intake-search.js";
import { INTAKE_PERSONAS } from "./intake-personas.js";
import type { Listing } from "./listings.js";

function listing(partial: Pick<Listing, "id" | "title" | "description"> & Partial<Listing>): Listing {
  return {
    company: "Example",
    url: `https://jobs.example.com/${partial.id}`,
    category: "",
    tags: [],
    location: "United States",
    salary: "",
    publishedAt: "2026-12-01",
    source: "Example",
    ...partial,
  };
}

test("each search uses words the person already said", () => {
  for (const persona of INTAKE_PERSONAS) {
    const blob = `${persona.industry}\n${persona.headline}\n${persona.answers.join("\n")}`.toLowerCase();
    const queries = queriesFor(persona);
    assert.ok(queries.length >= 1 && queries.length <= 3, persona.id);
    for (const query of queries) {
      assert.ok(blob.includes(query.toLowerCase()), `${persona.id} did not say "${query}"`);
    }
    const resume = resumeFromInterview(persona);
    assert.ok(resume.length >= 40);
    assert.ok(resume.includes("2026"));
    if (!persona.paidWorkHistory) assert.match(resume, /No paid work history/);
  }
});

test("the shortlist and the fit rank follow the interview", () => {
  const maya = INTAKE_PERSONAS.find((persona) => persona.id === "maya-chen");
  assert.ok(maya);
  const profile = profileFromPersona(maya);
  const board = [
    listing({
      id: "desk",
      title: "Customer service representative",
      description: "You will help people at a clinic desk, keep the schedule accurate, and check records.",
      location: "Sequim, Washington",
    }),
    listing({
      id: "engine",
      title: "Software engineer",
      description: "Required: 8 years building software systems and writing code.",
      location: "Remote",
    }),
    listing({
      id: "blank",
      title: "Unrelated opener",
      description: "A posting with none of the search words in the title.",
    }),
  ];
  const considered = considerListings(board, "customer service");
  assert.deepEqual(considered.map((item) => item.id), ["desk"]);
  board.push(
    listing({
      id: "senior",
      title: "Senior Customer Success Manager",
      description: "Lead a customer team.",
      salary: "93600-158400 USD yearly",
      location: "USA",
    }),
  );
  const ranked = rankCandidates(profile, board);
  assert.equal(ranked[0]?.id, "desk");
  assert.equal(ranked[0]?.passed, true);
  const senior = ranked.find((job) => job.id === "senior");
  assert.ok(senior);
  assert.equal(senior.passed, false);
  assert.ok(senior.gates.some((gate) => /year role/i.test(gate)));
  assert.ok(senior.gates.some((gate) => /posted pay starts/i.test(gate)));
  assert.ok(senior.breakdown.interviewProbability < 0.5);
  const engineer = ranked.find((job) => job.id === "engine");
  assert.ok(engineer);
  assert.equal(engineer.passed, false);
  assert.ok(engineer.gates.some((gate) => /years/i.test(gate)));
});
