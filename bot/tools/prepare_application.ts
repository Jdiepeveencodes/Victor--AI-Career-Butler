import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { handoffSignIn } from "../lib/browser.js";
import { factsFromResume, openApplication } from "../lib/form.js";
import { loadApplication, loadProfile, SIGN_IN_REASON, signedInUser } from "../lib/records.js";

export default defineTool({
  description: prompt`
    Open the official application for a queued job and fill the routine fields the resume already answers.
    Call this in the same turn as approve_application, after the Word links are ready.
    Do not submit the application. When browserUrl is present, the browser is minimized in the chat above the message box. Tell them to expand it and finish account sign-in there, then reply continue.
    Do not send them to a separate Chrome tab.
    Do not ask for a password.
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
    const prepared = await handoffSignIn(await openApplication(record.url, facts), facts);
    return {
      ready: prepared.blocked === null && !prepared.needsLogin && !prepared.needsSignIn,
      jobId,
      title: record.title,
      company: record.company,
      applicationUrl: prepared.applicationUrl,
      needsLogin: prepared.needsLogin || prepared.needsSignIn,
      blocked: prepared.blocked,
      browserUrl: prepared.browserUrl,
      pageUrl: prepared.pageUrl,
      where: prepared.where,
      answers: prepared.answers,
      filled: prepared.filled ?? [],
      unanswered: prepared.unanswered,
      submitted: false,
    };
  },
});
