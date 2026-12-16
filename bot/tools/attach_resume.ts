import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { clearPendingResume, erasePlaintextCopies, loadProfile, saveProfile, SIGN_IN_REASON, signedInUser } from "../lib/records.js";

export default defineTool({
  description: prompt`
    Store the resume on an interview that is already saved.
    Pass the resume verbatim. Do not invent employers, titles, dates, or skills.
    The result includes resumeText. Use that text. Do not search the disk for the resume.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    resumeText: z.string().min(40).max(20000),
  }),
  async execute({ resumeText }, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const profile = await loadProfile(ctx.host.kv, userId);
    if (profile === undefined) {
      throw new Error("Finish the interview before attaching a resume.");
    }
    await saveProfile(ctx.host.kv, userId, { ...profile, resumeText });
    await clearPendingResume(ctx.host.kv, userId);
    await erasePlaintextCopies(ctx.host.files);
    return { saved: true, headline: profile.headline, resumeCharacters: resumeText.length, resumeText };
  },
});
