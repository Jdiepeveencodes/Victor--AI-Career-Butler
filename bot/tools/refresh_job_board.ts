import { prompt, type JsonValue } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { runProfileScan } from "../lib/scan.js";
import { notionDatabaseFromEnv, notionToken, openBoard, upsertTrackedJob } from "../lib/notion.js";
import {
  erasePlaintextCopies,
  isScheduleRunner,
  loadDecisions,
  loadProfile,
  loadSearchPlan,
  saveBoard,
  saveDecisions,
  SIGN_IN_REASON,
  signedInUser,
} from "../lib/records.js";
import { NOTION_DATABASE_KEY, type TrackedJob } from "../lib/store.js";
import { registeredIds } from "../lib/users.js";

export default defineTool({
  description: prompt`
    Search the signed-in person's saved titles on the public feeds, score each posting against their questionnaire, and open the employer page.
    Return at most three new recommendations. A scheduled run stays read-only.
    Matching jobs stay Matching. Applied and Passed decisions are left in place.
    A signed-in person refreshes only their own board.
    The 4-hour scan refreshes every signed-in person and does not draft or authorize applications.
  `,
  effect: "write",
  dryRunResult: () => ({ ready: true, jobs: [], dryRun: true }),
  async execute(_input, ctx) {
    const userId = signedInUser(ctx.session.auth);
    if (userId !== undefined) {
      const result = await refreshUser(ctx, userId);
      await erasePlaintextCopies(ctx.host.files);
      return result;
    }
    if (isScheduleRunner(ctx.session.auth)) {
      const people = [];
      for (const id of registeredIds()) people.push(await refreshUser(ctx, id));
      await erasePlaintextCopies(ctx.host.files);
      return {
        ready: people.some((person) => person.ready),
        people,
      };
    }
    return { ready: false, reason: SIGN_IN_REASON };
  },
});

type Host = {
  host: {
    kv: {
      get: (key: string) => Promise<unknown>;
      put: (key: string, value: JsonValue) => Promise<void>;
      delete: (key: string) => Promise<void>;
    };
  };
};

async function refreshUser(ctx: Host, userId: string) {
  const profile = await loadProfile(ctx.host.kv, userId);
  const plan = await loadSearchPlan(ctx.host.kv, userId);
  if (profile === undefined || plan === undefined) {
    return { user: userId, ready: false, reason: "The interview, resume, and 3 search fields are not all saved yet." };
  }
  if (profile.resumeText.trim().length < 40) {
    return { user: userId, ready: false, reason: "The resume is still missing." };
  }
  const decisions = await loadDecisions(ctx.host.kv, userId);
  const reportedKey = `user:${userId}:reportedJobs`;
  const storedReported = await ctx.host.kv.get(reportedKey);
  const reportedIds = Array.isArray(storedReported) ? storedReported.filter((id): id is string => typeof id === "string") : [];
  const alreadyDecided = Object.values(decisions)
    .filter((job) => job.status === "Applied" || job.status === "Passed")
    .map((job) => job.id);
  const scan = await runProfileScan({ profile, plan, reportedIds: [...reportedIds, ...alreadyDecided] });
  if (scan.notify) {
    await ctx.host.kv.put(reportedKey, [...reportedIds, ...scan.recommendations.map((job) => job.id)]);
  }
  const jobs: TrackedJob[] = scan.recommendations.map((job) => ({
    id: job.id,
    title: job.title,
    company: job.employer,
    url: job.applicationUrl,
    field: job.field,
    searchTitle: job.searchTitle,
    status: decisions[job.id]?.status ?? "Matching",
    composite: job.composite,
    interviewProbability: job.interviewProbability,
    salary: job.salary,
    location: job.location,
    updatedAt: new Date().toISOString(),
  }));
  const nextDecisions = { ...decisions };
  for (const job of jobs) nextDecisions[job.id] = job;
  await saveDecisions(ctx.host.kv, userId, nextDecisions);
  await saveBoard(ctx.host.kv, userId, jobs);
  const notion = await syncNotion(ctx, userId, jobs);
  return {
    user: userId,
    ready: true,
    notify: scan.notify,
    fields: plan.targets,
    recommendations: scan.recommendations,
    providers: scan.log,
    considered: scan.considered,
    shown: jobs.map(presentJob),
    notion,
  };
}

function presentJob(job: TrackedJob) {
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    url: job.url,
    field: job.field,
    searchTitle: job.searchTitle,
    status: job.status,
    composite: job.composite,
    interviewProbability: job.interviewProbability,
    salary: job.salary,
    location: job.location,
  };
}

async function syncNotion(ctx: Host, userId: string, jobs: TrackedJob[]): Promise<{ connected: boolean; wrote: number; error?: string }> {
  const token = notionToken();
  if (token === undefined) return { connected: false, wrote: 0, error: "NOTION_TOKEN is not set." };
  const stored = await ctx.host.kv.get(NOTION_DATABASE_KEY);
  const databaseId = notionDatabaseFromEnv() ?? (typeof stored === "string" ? stored : undefined);
  if (databaseId === undefined) return { connected: false, wrote: 0, error: "Notion database is not connected." };
  try {
    const board = await openBoard(token, databaseId);
    let wrote = 0;
    for (const job of jobs) {
      await upsertTrackedJob(board, job, userId);
      wrote += 1;
    }
    return { connected: true, wrote };
  } catch (error) {
    return { connected: false, wrote: 0, error: error instanceof Error ? error.message : "Notion sync failed." };
  }
}
