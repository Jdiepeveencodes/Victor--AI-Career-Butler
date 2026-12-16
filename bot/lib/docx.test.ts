import assert from "node:assert/strict";
import test from "node:test";
import { documentDocx, documentFilename, packetUrl } from "./docx.js";
import { factsFromResume, prepareFromHtml } from "./form.js";
import { resumeTextFromFile } from "./resume-file.js";

const RESUME = `JESSE DIEPEVEEN
Sequim, WA | 253-202-5052 | jesse@example.com
linkedin.com/in/jesse-diepeveen

Summary
Banking and investigative operations.

Experience
KeyBank Personal Banker | Sequim, WA`;

test("a tailored resume becomes a Word file that still contains the text", async () => {
  const bytes = documentDocx(RESUME);
  const read = await resumeTextFromFile("resume.docx", bytes);
  assert.match(read.text, /JESSE DIEPEVEEN/);
  assert.match(read.text, /Banking and investigative operations/);
  assert.equal(documentFilename("Energy Exemplar", "Energy Market Analyst", "resume"), "Energy-Exemplar-Energy-Market-Analyst-resume.docx");
  assert.match(packetUrl("169272", "resume"), /jobId=169272&kind=resume/);
});

test("a public form is filled from the resume, and a login page is not", () => {
  const facts = factsFromResume(RESUME, "Sequim, WA");
  const html = `
    <a href="https://jobs.lever.co/example/apply">Apply</a>
    <label>Email</label>
    <label>Phone</label>
    <label>Why do you want this role?</label>
  `;
  const prepared = prepareFromHtml("https://jobicy.com/jobs/169272", html, facts);
  assert.equal(prepared.applicationUrl, "https://jobs.lever.co/example/apply");
  assert.equal(prepared.needsLogin, false);
  assert.deepEqual(prepared.answers.map((answer) => answer.label), ["Email", "Phone"]);
  assert.deepEqual(prepared.unanswered, ["Why do you want this role?"]);
  const login = prepareFromHtml("https://jobs.example.com/login", "Sign in to apply", facts);
  assert.equal(login.needsLogin, true);
  assert.deepEqual(login.answers, []);
  const board = prepareFromHtml(
    "https://jobicy.com/jobs/169272-energy-market-analyst-support",
    `<a href="https://jobicy.com/jobs/169272-energy-market-analyst-support">Apply now</a><label>Job title, company or skill</label><script>cf-turnstile</script>`,
    facts,
  );
  assert.match(board.blocked ?? "", /sign-in or a human check/);
  assert.deepEqual(board.answers, []);
});
