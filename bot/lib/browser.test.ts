import assert from "node:assert/strict";
import test from "node:test";
import { signInRequired } from "./browser.js";

test("a password field or an account wall needs the person to sign in", () => {
  assert.equal(signInRequired("https://jobicy.com/login", "Welcome", false), true);
  assert.equal(signInRequired("https://jobs.example.com/apply", "Email", true), true);
  assert.equal(signInRequired("https://jobs.example.com/apply", "Verify you are human", false), true);
  assert.equal(signInRequired("https://jobs.example.com/apply", "Email\nPhone\nResume", false), false);
  assert.equal(signInRequired("https://jobs.example.com/apply", "Apply now", false, true), true);
  assert.equal(signInRequired("https://jobs.example.com/jobs/1", "Energy Market Analyst", false, false), false);
  assert.equal(signInRequired("https://jobs.example.com/cdn-cgi/challenge-platform", "Just a moment", false), true);
  assert.equal(signInRequired("https://jobs.example.com/apply", "Checking your browser before accessing", false), true);
});
