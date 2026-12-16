import type { JsonValue } from "@grok/agent-sdk";
import { notionDatabaseFromEnv, notionToken, openBoard, upsertTrackedJob } from "./notion.js";
import { loadDecisions, saveDecisions } from "./records.js";
import { NOTION_DATABASE_KEY, type JobStatus, type TrackedJob } from "./store.js";

type Kv = {
  get: (key: string) => Promise<unknown>;
  put: (key: string, value: JsonValue) => Promise<void>;
  delete: (key: string) => Promise<void>;
};

export async function rememberDecision(kv: Kv, userId: string, job: TrackedJob, status: JobStatus): Promise<string> {
  const decisions = await loadDecisions(kv, userId);
  const next = { ...job, status, updatedAt: new Date().toISOString() };
  decisions[job.id] = next;
  await saveDecisions(kv, userId, decisions);
  const token = notionToken();
  const stored = await kv.get(NOTION_DATABASE_KEY);
  const databaseId = notionDatabaseFromEnv() ?? (typeof stored === "string" ? stored : undefined);
  if (token === undefined || databaseId === undefined) return "not connected";
  try {
    const board = await openBoard(token, databaseId);
    await upsertTrackedJob(board, next, userId);
    return status;
  } catch (error) {
    return error instanceof Error ? error.message : "Notion sync failed.";
  }
}
