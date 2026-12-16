import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { createBoard, notionDatabaseFromEnv, notionToken, openBoard, upsertTrackedJob } from "../lib/notion.js";
import { loadDecisions, SIGN_IN_REASON, signedInUser } from "../lib/records.js";
import { NOTION_DATABASE_KEY } from "../lib/store.js";

export default defineTool({
  description: prompt`
    Connect the Notion job tracker.
    Use a database id when the person already has one.
    Use a parent page id to create a database named Victor job tracker on that page.
    The integration token must already be in NOTION_TOKEN. Never ask the person to paste the token.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    databaseId: z.string().min(8).max(80).optional(),
    parentPageId: z.string().min(8).max(80).optional(),
  }),
  async execute(input, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) return { connected: false, reason: SIGN_IN_REASON };
    const token = notionToken();
    if (token === undefined) {
      return {
        connected: false,
        reason: "NOTION_TOKEN is not set. Add it to .env.local and restart Victor.",
      };
    }
    const requested = input.databaseId?.trim() || notionDatabaseFromEnv();
    const board =
      requested !== undefined && requested !== ""
        ? await openBoard(token, requested)
        : input.parentPageId !== undefined
          ? await createBoard(token, input.parentPageId.trim())
          : undefined;
    if (board === undefined) {
      return { connected: false, reason: "Provide a Notion database id or the page where the tracker should be created." };
    }
    await ctx.host.kv.put(NOTION_DATABASE_KEY, board.databaseId);
    const decisions = Object.values(await loadDecisions(ctx.host.kv, userId));
    let wrote = 0;
    for (const job of decisions) {
      await upsertTrackedJob(board, job, userId);
      wrote += 1;
    }
    return { connected: true, databaseId: board.databaseId, wrote };
  },
});
