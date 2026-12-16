import type { AuthContext, JsonValue } from "@grok/agent-sdk";
import {
  applicationKey,
  BOARD_KEY,
  DECISIONS_KEY,
  MATCHES_KEY,
  PROFILE_KEY,
  readApplication,
  readBoard,
  readDecisions,
  readMatches,
  readProfile,
  readSearchPlan,
  TARGETS_KEY,
  type ApplicationRecord,
  type MatchSnapshot,
  type Profile,
  type SearchPlan,
  type TrackedJob,
} from "./store.js";
import { registeredIds } from "./users.js";
import { openSeal, seal } from "./vault.js";

export const SIGN_IN_REASON =
  "Use the sign-in control on the playground and sign in with Google or Microsoft, then try again. Victor keeps each verified email's interview, resume, and job board separate.";

/**
 * Testing phase. Google and Microsoft routes stay in the project.
 * Set this to true to require a verified email before a profile can be saved.
 */
export const SIGN_IN_REQUIRED = false;

export const LOCAL_TEST_ID = "local";

type Kv = {
  get: (key: string) => Promise<unknown>;
  put: (key: string, value: JsonValue) => Promise<void>;
  delete: (key: string) => Promise<void>;
};

type Files = {
  remove: (path: string, options?: { scope?: "deployment" }) => Promise<void>;
  list: (prefix?: string, options?: { scope?: "deployment" }) => Promise<{ path: string }[]>;
};

const LEGACY: Record<string, string> = {
  profile: PROFILE_KEY,
  targets: TARGETS_KEY,
  decisions: DECISIONS_KEY,
  board: BOARD_KEY,
  matches: MATCHES_KEY,
};

export function signedInUser(auth: AuthContext | null, signInRequired = SIGN_IN_REQUIRED): string | undefined {
  if (auth === null || auth.principalType !== "user") return undefined;
  const id = auth.principalId;
  if (registeredIds().includes(id)) return id;
  if (!signInRequired && id === LOCAL_TEST_ID && (auth.authenticator === "local-dev" || auth.authenticator === "local-dev-strict")) {
    return LOCAL_TEST_ID;
  }
  return undefined;
}

export function isScheduleRunner(auth: AuthContext | null): boolean {
  return auth?.principalType === "runtime";
}

export async function loadProfile(kv: Kv, userId: string): Promise<Profile | undefined> {
  return loadRecord(kv, userId, "profile", readProfile);
}

export async function saveProfile(kv: Kv, userId: string, profile: Profile): Promise<void> {
  await saveRecord(kv, userId, "profile", profile);
}

const PENDING_RESUME = "resumePending";

/** Store an uploaded resume. It waits here until the interview profile exists. */
export async function storeResumeText(
  kv: Kv,
  userId: string,
  resumeText: string,
): Promise<{ waitingForInterview: boolean }> {
  const profile = await loadProfile(kv, userId);
  if (profile === undefined) {
    await saveRecord(kv, userId, PENDING_RESUME, resumeText);
    return { waitingForInterview: true };
  }
  await saveProfile(kv, userId, { ...profile, resumeText });
  await clearPendingResume(kv, userId);
  return { waitingForInterview: false };
}

export async function clearPendingResume(kv: Kv, userId: string): Promise<void> {
  await kv.delete(userKey(userId, PENDING_RESUME));
}

/** The resume on the profile, or an upload still waiting for the interview to be saved. */
export async function storedResumeText(kv: Kv, userId: string): Promise<string> {
  const profile = await loadProfile(kv, userId);
  const onProfile = profile?.resumeText ?? "";
  if (onProfile.trim().length >= 40) return onProfile;
  const stored = await kv.get(userKey(userId, PENDING_RESUME));
  if (typeof stored !== "string") return onProfile;
  const text = openSeal(stored);
  return typeof text === "string" ? text : onProfile;
}

/** Pasted text wins. An earlier upload is used when the interview saved an empty resume. */

export async function consumeResumeText(kv: Kv, userId: string, supplied: string): Promise<string> {
  if (supplied.trim() !== "") {
    await clearPendingResume(kv, userId);
    return supplied;
  }
  const stored = await kv.get(userKey(userId, PENDING_RESUME));
  await clearPendingResume(kv, userId);
  if (typeof stored !== "string") return "";
  const text = openSeal(stored);
  return typeof text === "string" ? text : "";
}

export async function loadSearchPlan(kv: Kv, userId: string): Promise<SearchPlan | undefined> {
  return loadRecord(kv, userId, "targets", readSearchPlan);
}

export async function saveSearchPlan(kv: Kv, userId: string, plan: SearchPlan): Promise<void> {
  await saveRecord(kv, userId, "targets", plan);
}

export async function loadDecisions(kv: Kv, userId: string): Promise<Record<string, TrackedJob>> {
  return (await loadRecord(kv, userId, "decisions", readDecisions)) ?? {};
}

export async function saveDecisions(kv: Kv, userId: string, decisions: Record<string, TrackedJob>): Promise<void> {
  await saveRecord(kv, userId, "decisions", decisions);
}

export async function loadBoard(kv: Kv, userId: string): Promise<TrackedJob[]> {
  return (await loadRecord(kv, userId, "board", readBoard)) ?? [];
}

export async function saveBoard(kv: Kv, userId: string, jobs: TrackedJob[]): Promise<void> {
  await saveRecord(kv, userId, "board", jobs);
}

export async function loadMatches(kv: Kv, userId: string): Promise<MatchSnapshot | undefined> {
  return loadRecord(kv, userId, "matches", readMatches);
}

export async function saveMatches(kv: Kv, userId: string, snapshot: MatchSnapshot): Promise<void> {
  await saveRecord(kv, userId, "matches", snapshot);
}

export async function loadApplication(kv: Kv, userId: string, jobId: string): Promise<ApplicationRecord | undefined> {
  const current = await kv.get(userKey(userId, `application:${jobId}`));
  if (typeof current === "string") return readApplication(openSeal(current));
  if (soleUser(userId)) {
    const prior = await kv.get(userKey("jesse", `application:${jobId}`));
    if (typeof prior === "string") {
      const record = readApplication(openSeal(prior));
      if (record !== undefined) {
        await kv.put(userKey(userId, `application:${jobId}`), prior);
        await kv.delete(userKey("jesse", `application:${jobId}`));
        return record;
      }
    }
  }
  if (!soleUser(userId)) return undefined;
  const legacy = await kv.get(applicationKey(jobId));
  const record = readApplication(legacy);
  if (record === undefined) return undefined;
  await kv.put(userKey(userId, `application:${jobId}`), seal(legacy));
  await kv.delete(applicationKey(jobId));
  return record;
}

export async function saveApplication(kv: Kv, userId: string, record: ApplicationRecord): Promise<void> {
  await kv.put(userKey(userId, `application:${record.jobId}`), seal(record));
  await kv.delete(applicationKey(record.jobId));
}

export async function erasePlaintextCopies(files: Files): Promise<void> {
  const scope = { scope: "deployment" as const };
  await files.remove("profile/resume.txt", scope).catch(() => undefined);
  let entries: { path: string }[] = [];
  try {
    entries = await files.list("applications", scope);
  } catch {
    entries = [];
  }
  for (const entry of entries) {
    if (entry.path.endsWith(".json")) await files.remove(entry.path, scope).catch(() => undefined);
  }
}

async function loadRecord<T>(
  kv: Kv,
  userId: string,
  name: string,
  parse: (value: unknown) => T | undefined,
): Promise<T | undefined> {
  const current = await kv.get(userKey(userId, name));
  if (typeof current === "string") return parse(openSeal(current));
  if (soleUser(userId)) {
    const prior = await kv.get(userKey("jesse", name));
    if (typeof prior === "string") {
      const parsed = parse(openSeal(prior));
      if (parsed !== undefined) {
        await kv.put(userKey(userId, name), prior);
        await kv.delete(userKey("jesse", name));
        return parsed;
      }
    }
  }
  if (!soleUser(userId)) return undefined;
  const legacyKey = LEGACY[name];
  if (legacyKey === undefined) return undefined;
  const legacy = await kv.get(legacyKey);
  if (legacy === undefined) return undefined;
  const parsed = parse(legacy);
  if (parsed === undefined) return undefined;
  await kv.put(userKey(userId, name), seal(legacy));
  await kv.delete(legacyKey);
  return parsed;
}

async function saveRecord(kv: Kv, userId: string, name: string, value: unknown): Promise<void> {
  await kv.put(userKey(userId, name), seal(value));
  const legacyKey = LEGACY[name];
  if (legacyKey !== undefined && soleUser(userId)) await kv.delete(legacyKey);
}

function userKey(userId: string, name: string): string {
  return `user:${userId}:${name}`;
}

function soleUser(userId: string): boolean {
  const ids = registeredIds();
  return ids.length === 1 && ids[0] === userId;
}
