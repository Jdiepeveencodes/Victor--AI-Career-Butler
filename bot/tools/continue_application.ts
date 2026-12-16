import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { browserViewUrl, fillBrowser, readBrowser } from "../lib/browser.js";
import { factsFromResume } from "../lib/form.js";
import { loadApplication, loadProfile, SIGN_IN_REASON, signedInUser } from "../lib/records.js";

export default defineTool({
  description: prompt`
    Read Victor's browser after the person says they finished the account sign-in.
    Call this when they reply continue. If the page still needs a sign-in, ask them to finish it in the browser.
    Fill routine fields that are visible. Never type a password. Do not submit.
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
      return {
        ready: false,
        jobId,
        browserUrl: browserViewUrl(),
        reason: "Victor's browser is not open. Ask the person to open the browser link from the last reply.",
      };
    }
    if (page.needsSignIn) {
      return {
        ready: false,
        jobId,
        needsSignIn: true,
        browserUrl: browserViewUrl(),
        pageUrl: page.pageUrl,
        reason: "The page still needs the person to finish sign-in in Victor's browser. Ask them to do that, then reply continue. Do not ask for the password.",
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
      filled,
      submitted: false,
    };
  },
});
