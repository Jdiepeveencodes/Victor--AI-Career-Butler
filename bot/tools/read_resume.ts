import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { SIGN_IN_REASON, signedInUser, storedResumeText } from "../lib/records.js";

export default defineTool({
  description: prompt`
    Read the resume already stored for this person.
    Call this once when you need the text and the latest save_profile or attach_resume result did not include it.
    The resume is encrypted. Do not search the disk, the session workspace, or memory files.
    If resumeText is empty, ask them to use Upload and stop. Do not call this again in the same turn.
  `,
  effect: "read",
  inputSchema: z.object({}),
  async execute(_input, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const resumeText = await storedResumeText(ctx.host.kv, userId);
    return {
      saved: resumeText.trim().length >= 40,
      resumeCharacters: resumeText.trim().length,
      resumeText,
    };
  },
});
