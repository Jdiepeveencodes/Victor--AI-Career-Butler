import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { onetTitles } from "../lib/listings.js";
import { consumeResumeText, erasePlaintextCopies, saveProfile, SIGN_IN_REASON, signedInUser } from "../lib/records.js";
import { scoreInterests } from "../lib/riasec.js";
import type { Profile } from "../lib/store.js";

const Rating = z.number().int().min(1).max(5);

export default defineTool({
  description: prompt`
    Save the 25 interview answers and return the Holland code.
    Call this once, after the final answer, before you synthesize the profile.
    answers are the person's words, in question order.
    ratings are twelve scores for the Holland questions only, in the order those questions were asked.
    1 means they want to avoid that work and 5 means they want to do it.
    Pass resumeText verbatim when they pasted one, or an empty string when they have not.
    An empty string keeps a resume they already uploaded.
    The result includes resumeText. Use that text. Do not search the disk for the resume.
    Do not invent employers, titles, dates, or skills.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    answers: z.array(z.string().min(1).max(4000)).length(25),
    ratings: z.array(Rating).length(12),
    resumeText: z.string().max(20000),
    headline: z.string().min(2).max(120),
    location: z.string().min(2).max(120),
    workMode: z.enum(["remote", "hybrid", "onsite", "flexible"]),
    yearsExperience: z.number().int().min(0).max(60),
    incomeFloor: z.string().min(1).max(200),
    nonnegotiables: z.string().min(1).max(500),
  }),
  async execute(input, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const interest = scoreInterests(input.ratings);
    const titles = await onetTitles(input.headline);
    const resumeText = await consumeResumeText(ctx.host.kv, userId, input.resumeText);
    const profile: Profile = {
      answers: input.answers,
      ratings: input.ratings,
      scores: interest.scores,
      code: interest.code,
      letters: interest.letters,
      families: interest.families,
      onetTitles: titles,
      resumeText,
      headline: input.headline,
      location: input.location,
      workMode: input.workMode,
      yearsExperience: input.yearsExperience,
      incomeFloor: input.incomeFloor,
      nonnegotiables: input.nonnegotiables,
    };
    await saveProfile(ctx.host.kv, userId, profile);
    await erasePlaintextCopies(ctx.host.files);
    return {
      saved: true,
      code: profile.code,
      scores: profile.scores,
      families: profile.families,
      onetTitles: profile.onetTitles,
      scale: "Each Holland letter is the average of its two interview ratings, from 1 to 5. Higher means they want that kind of work.",
      resumeCharacters: profile.resumeText.trim().length,
      resumeText: profile.resumeText,
    };
  },
});
