import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { INTAKE_PERSONAS, intakeReport, scoreIntake } from "./intake-personas.js";
import { QUESTIONS } from "./riasec.js";

const GOLDEN = new URL("./intake-personas.golden.txt", import.meta.url);

test("ten fixed intake interviews stay comparable across runs", () => {
  assert.equal(INTAKE_PERSONAS.length, 10);
  assert.equal(QUESTIONS.length, 25);
  const industries = new Set(INTAKE_PERSONAS.map((persona) => persona.industry));
  assert.equal(industries.size, INTAKE_PERSONAS.length - 1, "software appears twice, every other industry once");
  const noHistory = INTAKE_PERSONAS.filter((persona) => !persona.paidWorkHistory);
  assert.deepEqual(
    noHistory.map((persona) => persona.id),
    ["maya-chen", "andre-williams", "priya-shah"],
  );
  for (const persona of noHistory) {
    assert.equal(persona.yearsExperience, 0);
    assert.match(persona.answers[17] ?? "", /zero years of paid work/i);
  }
  const years = INTAKE_PERSONAS.map((persona) => persona.yearsExperience);
  assert.deepEqual(years, [0, 0, 0, 3, 14, 11, 8, 6, 17, 22]);
  for (const persona of INTAKE_PERSONAS) {
    assert.equal(persona.answers.length, 25, persona.id);
    assert.equal(persona.ratings.length, 12, persona.id);
    assert.ok(persona.headline.length > 0);
    assert.ok(persona.location.length > 0);
    assert.ok(["remote", "hybrid", "onsite", "flexible"].includes(persona.workMode));
    const scored = scoreIntake(persona);
    assert.equal(scored.interest.code.length, 3);
    for (const letter of ["R", "I", "A", "S", "E", "C"] as const) {
      assert.ok(scored.interest.scores[letter] >= 1 && scored.interest.scores[letter] <= 5);
    }
  }
  const report = intakeReport();
  const golden = readFileSync(GOLDEN, "utf8");
  assert.equal(report, golden);
});
