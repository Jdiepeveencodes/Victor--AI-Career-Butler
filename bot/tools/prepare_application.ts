import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { factsFromResume, prepareFromHtml } from "../lib/form.js";
import { loadApplication, loadProfile, SIGN_IN_REASON, signedInUser } from "../lib/records.js";

export default defineTool({
  description: prompt`
    Open the official application for a queued job and fill the routine fields the resume already answers.
    Call this in the same turn as approve_application, after the Word links are ready.
    Do not submit the application. A login, a CAPTCHA, or an essay question stops for the person.
    A scheduled scan must not call this tool.
  `,
  effect: "read",
  inputSchema: z.object({
    jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  }),
  dryRunResult: ({ jobId }) => ({ ready: false, jobId, dryRun: true }),
  async execute({ jobId }, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const record = await loadApplication(ctx.host.kv, userId, jobId);
    if (record === undefined) throw new Error("No queued application exists for that job.");
    const profile = await loadProfile(ctx.host.kv, userId);
    const facts = factsFromResume(record.tailoredResume, profile?.location ?? "");
    let html = "";
    let pageUrl = record.url;
    try {
      const response = await fetch(record.url, {
        headers: { accept: "text/html", "user-agent": "VictorCareerAgent/0.1" },
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
      });
      pageUrl = response.url || record.url;
      html = await response.text();
    } catch {
      return {
        ready: false,
        jobId,
        applicationUrl: record.url,
        reason: "The application page could not be opened. Give the person the posting link.",
      };
    }
    let prepared = prepareFromHtml(pageUrl, html, facts);
    if (!prepared.needsLogin && prepared.applicationUrl !== pageUrl) {
      try {
        const next = await fetch(prepared.applicationUrl, {
          headers: { accept: "text/html", "user-agent": "VictorCareerAgent/0.1" },
          redirect: "follow",
          signal: AbortSignal.timeout(12000),
        });
        const nextHtml = await next.text();
        prepared = prepareFromHtml(next.url || prepared.applicationUrl, nextHtml, facts);
      } catch {
        prepared = { ...prepared, answers: [], unanswered: [] };
      }
    }
    return {
      ready: !prepared.needsLogin,
      jobId,
      title: record.title,
      company: record.company,
      applicationUrl: prepared.applicationUrl,
      needsLogin: prepared.needsLogin,
      answers: prepared.answers,
      unanswered: prepared.unanswered,
      submitted: false,
      next: prepared.needsLogin
        ? "The form needs the person to sign in. Give them the application link and stop."
        : "Show the application link and the filled routine answers. Do not submit.",
    };
  },
});
