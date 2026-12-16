import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { rememberDecision } from "../lib/board.js";
import { erasePlaintextCopies, loadApplication, saveApplication, SIGN_IN_REASON, signedInUser } from "../lib/records.js";
import type { TrackedJob } from "../lib/store.js";

export default defineTool({
  description: prompt`
    Authorize one queued application after the user names that job and agrees.
    The host asks the user to confirm before this runs.
    A scheduled scan must not call this tool.
    After it runs, give the user the resume, the cover letter when one is stored, and the posting URL.
  `,
  needsApproval: true,
  effect: "idempotent",
  inputSchema: z.object({
    jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  }),
  dryRunResult: ({ jobId }) => ({ authorized: false, jobId, dryRun: true }),
  async execute({ jobId }, ctx) {
    if (ctx.approvedBy === undefined) {
      throw new Error("Victor cannot authorize this application until you approve it.");
    }
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const current = await loadApplication(ctx.host.kv, userId, jobId);
    if (current === undefined) {
      throw new Error("No queued application exists for that job.");
    }
    if (current.status === "approved") {
      return {
        authorized: true,
        alreadyAuthorized: true,
        jobId: current.jobId,
        title: current.title,
        company: current.company,
        url: current.url,
        tailoredResume: current.tailoredResume,
        coverLetter: current.coverLetter,
      };
    }
    const approved = {
      ...current,
      status: "approved" as const,
      approvedAt: new Date().toISOString(),
    };
    await saveApplication(ctx.host.kv, userId, approved);
    await erasePlaintextCopies(ctx.host.files);
    const tracked: TrackedJob = {
      id: approved.jobId,
      title: approved.title,
      company: approved.company,
      url: approved.url,
      field: "",
      searchTitle: approved.title,
      status: "Applied",
      composite: approved.composite,
      interviewProbability: approved.interviewProbability,
      salary: "",
      location: "",
      updatedAt: approved.approvedAt ?? new Date().toISOString(),
    };
    const notion = await rememberDecision(ctx.host.kv, userId, tracked, "Applied");
    return {
      authorized: true,
      alreadyAuthorized: false,
      jobId: approved.jobId,
      title: approved.title,
      company: approved.company,
      url: approved.url,
      composite: approved.composite,
      interviewProbability: approved.interviewProbability,
      tailoredResume: approved.tailoredResume,
      coverLetter: approved.coverLetter,
      notion,
    };
  },
});
