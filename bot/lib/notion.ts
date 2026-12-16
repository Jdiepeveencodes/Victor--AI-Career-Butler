import type { JobStatus, TrackedJob } from "./store.js";

const NOTION_VERSION = "2022-06-28";

type NotionProperty = { type?: string };

export type NotionBoard = {
  token: string;
  databaseId: string;
  titleProperty: string;
};

export function notionToken(): string | undefined {
  const token = process.env.NOTION_TOKEN?.trim();
  return token === "" ? undefined : token;
}

export function notionDatabaseFromEnv(): string | undefined {
  const id = process.env.NOTION_DATABASE_ID?.trim();
  return id === "" ? undefined : id;
}

export async function openBoard(token: string, databaseId: string): Promise<NotionBoard> {
  const database = await notionRequest(token, "GET", `/v1/databases/${databaseId}`);
  const properties = readProperties(database);
  const titleProperty = Object.entries(properties).find(([, value]) => value.type === "title")?.[0] ?? "Role";
  await notionRequest(token, "PATCH", `/v1/databases/${databaseId}`, {
    properties: trackerProperties(titleProperty, properties),
  });
  return { token, databaseId, titleProperty };
}

export async function createBoard(token: string, parentPageId: string): Promise<NotionBoard> {
  const created = await notionRequest(token, "POST", "/v1/databases", {
    parent: { type: "page_id", page_id: parentPageId },
    title: [{ type: "text", text: { content: "Victor job tracker" } }],
    properties: {
      Role: { title: {} },
      ...trackerProperties("Role", {}),
    },
  });
  const databaseId = typeof created.id === "string" ? created.id : "";
  if (databaseId === "") throw new Error("Notion created a database without an id.");
  return { token, databaseId, titleProperty: "Role" };
}

export async function upsertTrackedJob(
  board: NotionBoard,
  job: TrackedJob,
  owner: string,
): Promise<"created" | "updated" | "kept"> {
  const existing = await findPage(board, job.id, owner);
  if (existing === undefined) {
    await notionRequest(board.token, "POST", "/v1/pages", {
      parent: { database_id: board.databaseId },
      properties: pageProperties(board.titleProperty, job, job.status, owner),
    });
    return "created";
  }
  const locked = existing.status === "Applied" || existing.status === "Passed";
  const status = locked && job.status === "Matching" ? existing.status : job.status;
  await notionRequest(board.token, "PATCH", `/v1/pages/${existing.pageId}`, {
    properties: pageProperties(board.titleProperty, job, status, owner),
  });
  return locked && job.status === "Matching" ? "kept" : "updated";
}

async function findPage(
  board: NotionBoard,
  jobId: string,
  owner: string,
): Promise<{ pageId: string; status: JobStatus } | undefined> {
  const body = await notionRequest(board.token, "POST", `/v1/databases/${board.databaseId}/query`, {
    page_size: 1,
    filter: {
      and: [
        { property: "Job id", rich_text: { equals: jobId } },
        {
          or: [
            { property: "Owner", rich_text: { equals: owner } },
            { property: "Owner", rich_text: { is_empty: true } },
          ],
        },
      ],
    },
  });
  const results = Array.isArray(body.results) ? body.results : [];
  const page = results[0];
  if (typeof page !== "object" || page === null || typeof (page as { id?: unknown }).id !== "string") return undefined;
  return { pageId: (page as { id: string }).id, status: readStatus(page) };
}

function readStatus(page: unknown): JobStatus {
  if (typeof page !== "object" || page === null) return "Matching";
  const properties = (page as { properties?: unknown }).properties;
  if (typeof properties !== "object" || properties === null) return "Matching";
  const status = (properties as { Status?: { select?: { name?: unknown } } }).Status?.select?.name;
  if (status === "Applied" || status === "Passed" || status === "Matching") return status;
  return "Matching";
}

function trackerProperties(titleProperty: string, existing: Record<string, NotionProperty>): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  if (existing[titleProperty] === undefined) properties[titleProperty] = { title: {} };
  const add = (name: string, schema: unknown) => {
    if (existing[name] === undefined) properties[name] = schema;
  };
  add("Company", { rich_text: {} });
  add("Link", { url: {} });
  add("Field", { rich_text: {} });
  add("Search title", { rich_text: {} });
  add("Status", {
    select: {
      options: [
        { name: "Matching", color: "blue" },
        { name: "Applied", color: "green" },
        { name: "Passed", color: "gray" },
      ],
    },
  });
  add("Fit", { number: { format: "number" } });
  add("Interview odds", { number: { format: "percent" } });
  add("Pay", { rich_text: {} });
  add("Location", { rich_text: {} });
  add("Found", { date: {} });
  add("Job id", { rich_text: {} });
  add("Owner", { rich_text: {} });
  return properties;
}

function pageProperties(
  titleProperty: string,
  job: TrackedJob,
  status: JobStatus,
  owner: string,
): Record<string, unknown> {
  return {
    [titleProperty]: { title: [richText(job.title)] },
    Company: { rich_text: [richText(job.company)] },
    Link: { url: job.url },
    Field: { rich_text: [richText(job.field)] },
    "Search title": { rich_text: [richText(job.searchTitle)] },
    Status: { select: { name: status } },
    Fit: { number: job.composite },
    "Interview odds": { number: job.interviewProbability },
    Pay: { rich_text: job.salary === "" ? [] : [richText(job.salary)] },
    Location: { rich_text: job.location === "" ? [] : [richText(job.location)] },
    Found: { date: { start: job.updatedAt.slice(0, 10) } },
    "Job id": { rich_text: [richText(job.id)] },
    Owner: { rich_text: [richText(owner)] },
  };
}

function richText(content: string): { type: "text"; text: { content: string } } {
  return { type: "text", text: { content: content.slice(0, 2000) } };
}

function readProperties(body: Record<string, unknown>): Record<string, NotionProperty> {
  const properties = body.properties;
  if (typeof properties !== "object" || properties === null) return {};
  return properties as Record<string, NotionProperty>;
}

async function notionRequest(
  token: string,
  method: "GET" | "POST" | "PATCH",
  path: string,
  payload?: unknown,
): Promise<Record<string, unknown>> {
  const response = await fetch(`https://api.notion.com${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "notion-version": NOTION_VERSION,
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && typeof (body as { message?: unknown }).message === "string"
        ? (body as { message: string }).message
        : `Notion responded ${response.status}.`;
    throw new Error(message);
  }
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}
