import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { rememberDecision } from "../lib/board.js";
import { packetUrl } from "../lib/docx.js";
import { erasePlaintextCopies, loadApplication, saveApplication, SIGN_IN_REASON, signedInUser } from "../lib/records.js";
import type { TrackedJob } from "../lib/store.js";

export default defineTool({
  description: prompt`
    Release the tailored resume and cover letter for a job the user already named with APPROVE.
    That reply is the approval. Do not ask for another confirmation.
    A scheduled scan must not call this tool.
    After it runs, give the user the Word document links and then call prepare_application.
    Do not paste the resume or the cover letter into the chat.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  }),
  dryRunResult: ({ jobId }) => ({ authorized: false, jobId, dryRun: true }),
  async execute({ jobId }, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId === undefined) throw new Error(SIGN_IN_REASON);
    const current = await loadApplication(ctx.host.kv, userId, jobId);
    if (current === undefined) {
      throw new Error("No queued application exists for that job.");
    }
    if (current.status === "approved") {
      return packetResult(current, true);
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
    return { ...packetResult(approved, false), composite: approved.composite, interviewProbability: approved.interviewProbability, notion };
  },
});

function packetResult(record: { jobId: string; title: string; company: string; url: string; coverLetter: string | null }, alreadyAuthorized: boolean) {
  return {
    authorized: true,
    alreadyAuthorized,
    jobId: record.jobId,
    title: record.title,
    company: record.company,
    url: record.url,
    resumeUrl: packetUrl(record.jobId, "resume"),
    ...(record.coverLetter !== null && record.coverLetter.trim() !== "" ? { coverLetterUrl: packetUrl(record.jobId, "cover") } : {}),
    showAs: "Hyperlink only. Do not paste the document text.",
  };
}
