import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { loadProfile, saveSearchPlan, SIGN_IN_REASON, signedInUser } from "../lib/records.js";
import type { SearchPlan } from "../lib/store.js";

const Target = z.object({
  field: z.string().min(2).max(80),
  titles: z.array(z.string().min(2).max(80)).min(1).max(4),
});

export default defineTool({
  description: prompt`
    Save the top 3 career fields and the position titles to search for each one.
    Call this once the interview and the resume are both saved.
    The 4-hour scan uses only these titles. Replace the plan when the person changes direction.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    targets: z.array(Target).length(3),
  }),
  async execute({ targets }, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const profile = await loadProfile(ctx.host.kv, userId);
    if (profile === undefined) {
      throw new Error("Finish the interview before saving search targets.");
    }
    if (profile.resumeText.trim().length < 40) {
      throw new Error("Save the resume before saving search targets.");
    }
    const plan: SearchPlan = {
      savedAt: new Date().toISOString(),
      targets: targets.map((target) => ({
        field: target.field.trim(),
        titles: target.titles.map((title) => title.trim()),
      })),
    };
    await saveSearchPlan(ctx.host.kv, userId, plan);
    return { saved: true, targets: plan.targets, cadence: "Every 4 hours." };
  },
});
