import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { rememberDecision } from "../lib/board.js";
import { loadDecisions, SIGN_IN_REASON, signedInUser } from "../lib/records.js";

export default defineTool({
  description: prompt`
    Mark a shown job as Passed when the person says they are not interested.
    Do not draft materials for a passed job.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  }),
  async execute({ jobId }, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const decisions = await loadDecisions(ctx.host.kv, userId);
    const job = decisions[jobId];
    if (job === undefined) throw new Error("That job is not on the board yet.");
    if (job.status === "Applied") throw new Error("That job is already marked Applied.");
    const notion = await rememberDecision(ctx.host.kv, userId, job, "Passed");
    return { passed: true, jobId, title: job.title, company: job.company, url: job.url, notion };
  },
});
