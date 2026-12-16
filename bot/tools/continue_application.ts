import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { browserViewUrl, fillBrowser, openApplyBrowser, readBrowser } from "../lib/browser.js";
import { factsFromResume } from "../lib/form.js";
import { loadApplication, loadProfile, SIGN_IN_REASON, signedInUser } from "../lib/records.js";

export default defineTool({
  description: prompt`
    Read the minimized browser in the chat after the person says they finished the account sign-in.
    Call this when they reply continue. If the page still needs a sign-in, ask them to expand that browser and finish it there.
    Fill routine fields that are visible. Never type a password. Do not submit. Do not send them to a separate Chrome tab.
  `,
  effect: "write",
  inputSchema: z.object({
    jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  }),
  dryRunResult: ({ jobId }) => ({ ready: false, jobId, dryRun: true }),
  async execute({ jobId }, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const record = await loadApplication(ctx.host.kv, userId, jobId);
    if (record === undefined) throw new Error("No application is open for that job.");
    let page;
    try {
      page = await readBrowser();
    } catch {
      page = undefined;
    }
    if (page === undefined || (!page.needsSignIn && !page.hasFields)) {
      try {
        page = await openApplyBrowser(record.url);
      } catch {
        return {
          ready: false,
          jobId,
          browserUrl: browserViewUrl(),
          where: "minimized in the chat, above the message box",
          reason: "Victor's browser did not open. Ask them to reply continue again.",
        };
      }
    }
    if (page.needsSignIn || !page.hasFields) {
      return {
        ready: false,
        jobId,
        needsSignIn: true,
        browserUrl: browserViewUrl(),
        pageUrl: page.pageUrl,
        where: "minimized in the chat, above the message box",
        reason: "The employer page is minimized in the chat above the message box. Ask them to expand it, finish the account sign-in there, and reply continue.",
      };
    }
    const profile = await loadProfile(ctx.host.kv, userId);
    const filled = await fillBrowser(factsFromResume(record.tailoredResume, profile?.location ?? ""));
    return {
      ready: true,
      jobId,
      needsSignIn: false,
      pageUrl: page.pageUrl,
      title: page.title,
      where: "minimized in the chat, above the message box",
      filled,
      submitted: false,
    };
  },
});
