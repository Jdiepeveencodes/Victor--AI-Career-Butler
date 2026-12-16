import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { resumeStaysGrounded } from "../lib/fit.js";
import {
  erasePlaintextCopies,
  loadApplication,
  loadMatches,
  loadProfile,
  saveApplication,
  SIGN_IN_REASON,
  signedInUser,
} from "../lib/records.js";
import type { ApplicationRecord } from "../lib/store.js";

export default defineTool({
  description: prompt`
    Store an ATS resume and optional cover letter for a job that match_jobs already accepted.
    This queues the packet. It does not authorize or submit it.
    The resume must restate only facts from the saved resume.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
    tailoredResume: z.string().min(200).max(15000),
    coverLetter: z.string().min(80).max(4000).optional(),
  }),
  dryRunResult: ({ jobId }) => ({ queued: false, jobId, dryRun: true }),
  async execute({ jobId, tailoredResume, coverLetter }, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const profile = await loadProfile(ctx.host.kv, userId);
    if (profile === undefined) {
      throw new Error("Save a profile before queueing an application.");
    }
    const existing = await loadApplication(ctx.host.kv, userId, jobId);
    if (existing?.status === "approved") {
      throw new Error("This application is already authorized. Leave the packet as it is.");
    }
    const snapshot = await loadMatches(ctx.host.kv, userId);
    const job = snapshot?.jobs.find((entry) => entry.id === jobId && entry.passed);
    if (job === undefined) {
      throw new Error("That job is not in the current set of matches that cleared the bar.");
    }
    if (!resumeStaysGrounded(profile.resumeText, tailoredResume)) {
      throw new Error("The tailored resume drops too many facts from the source resume. Rewrite it from the source.");
    }
    if (job.coverLetterNeeded && (coverLetter === undefined || coverLetter.trim().length < 80)) {
      throw new Error("This posting asks for a cover letter.");
    }
    const record: ApplicationRecord = {
      jobId,
      title: job.title,
      company: job.company,
      url: job.url,
      composite: job.breakdown.composite,
      interviewProbability: job.breakdown.interviewProbability,
      tailoredResume,
      coverLetter: job.coverLetterNeeded ? (coverLetter ?? null) : null,
      status: "pending",
      queuedAt: new Date().toISOString(),
      approvedAt: null,
    };
    await saveApplication(ctx.host.kv, userId, record);
    await erasePlaintextCopies(ctx.host.files);
    return {
      queued: true,
      status: "pending" as const,
      jobId,
      title: job.title,
      company: job.company,
      url: job.url,
      composite: job.breakdown.composite,
      interviewProbability: job.breakdown.interviewProbability,
      coverLetterStored: record.coverLetter !== null,
    };
  },
});
