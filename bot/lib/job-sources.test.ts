import assert from "node:assert/strict";
import test from "node:test";
import { resetDiscoveryForTests, takeDueSources } from "./discover.js";
import { interpretSourcePage, jobSources, listingsFromPage, sourcesForSearch } from "./job-sources.js";
import type { JobSource } from "./job-sources.js";

test("the catalog keeps enabled public sources and leaves disabled ones out", () => {
  const sources = jobSources();
  assert.ok(sources.length > 40);
  assert.equal(sources.find((source) => source.id === "linkedin_jobs")?.enabled, true);
  assert.equal(sources.find((source) => source.id === "careerbuilder")?.enabled, false);
  assert.equal(sources.find((source) => source.id === "google_jobs")?.enabled, false);
  assert.equal(sources.find((source) => source.id === "acams_career_center")?.enabled, false);
  const selected = sourcesForSearch("Operations Analyst");
  assert.ok(selected.some((source) => source.id === "linkedin_jobs"));
  assert.ok(selected.every((source) => source.enabled && source.searchMethod === "public_web_search"));
  assert.equal(selected.some((source) => source.id === "acfe_career_center"), false);
  assert.equal(selected.some((source) => source.id === "city_of_sequim"), false);
});

test("a fraud search includes the specialist board, and Sequim includes local government", () => {
  assert.ok(sourcesForSearch("Fraud analyst").some((source) => source.id === "acfe_career_center"));
  assert.ok(sourcesForSearch("Operations Analyst", "Sequim, WA").some((source) => source.id === "city_of_sequim"));
  assert.equal(sourcesForSearch("Operations Analyst", "Chicago, IL").some((source) => source.id === "city_of_sequim"), false);
});

test("a page keeps a posting on the source path and drops a login wall", () => {
  const affirm = jobSources().find((source) => source.id === "affirm");
  assert.ok(affirm);
  const html = `
    <a href="https://job-boards.greenhouse.io/affirm/jobs/1">Fraud operations analyst</a>
    <a href="https://job-boards.greenhouse.io/other/jobs/2">Other company analyst</a>
    <a href="https://example.com/jobs/3">Outside analyst</a>
    <script type="application/ld+json">
      {"@type":"JobPosting","title":"Payments analyst","url":"https://job-boards.greenhouse.io/affirm/jobs/9","hiringOrganization":{"name":"Someone else"},"jobLocation":{"address":{"addressCountry":"United States"}},"datePosted":"2026-12-01"}
    </script>
  `;
  const listings = listingsFromPage(affirm as JobSource, html, affirm?.url ?? "");
  assert.deepEqual(listings.map((listing) => listing.title).sort(), ["Fraud operations analyst", "Payments analyst"]);
  assert.equal(listings.every((listing) => listing.company === "Affirm"), true);
  assert.equal(listings.find((listing) => listing.title === "Payments analyst")?.location, "United States");
  const blocked = interpretSourcePage(affirm as JobSource, 200, "https://www.linkedin.com/login", "Sign in to see jobs");
  assert.equal(blocked.ok, false);
  assert.match(blocked.error ?? "", /login/);
});

test("each search reads only a few catalog pages, then waits for the next ones", () => {
  resetDiscoveryForTests();
  const first = takeDueSources("Operations Analyst", "", Date.now()).map((source) => source.id);
  const second = takeDueSources("Operations Analyst", "", Date.now()).map((source) => source.id);
  assert.equal(first.length, 6);
  assert.equal(second.length, 6);
  assert.equal(first.some((id) => second.includes(id)), false);
  assert.equal(first.includes("remotive"), false);
  assert.equal(first.includes("working_nomads"), false);
});
