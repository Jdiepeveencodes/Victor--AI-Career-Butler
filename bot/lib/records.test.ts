import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import type { AuthContext } from "@grok/agent-sdk";
import { consumeResumeText, LOCAL_TEST_ID, saveProfile, signedInUser, storedResumeText, storeResumeText } from "./records.js";
import type { Profile } from "./store.js";

function auth(overrides: Partial<AuthContext> = {}): AuthContext {
  return {
    authenticator: "local-dev-strict",
    principalId: LOCAL_TEST_ID,
    principalType: "user",
    ...overrides,
  };
}

test("a local playground session can save the questionnaire while sign-in is off", () => {
  assert.equal(signedInUser(auth(), false), LOCAL_TEST_ID);
});

test("a local playground session is refused when sign-in is required", () => {
  assert.equal(signedInUser(auth(), true), undefined);
});

test("a verified email is kept when it is on the allowlist", () => {
  const previous = process.env.VICTOR_USERS;
  process.env.VICTOR_USERS = "ada@example.com";
  try {
    assert.equal(
      signedInUser(auth({ authenticator: "victor-email", principalId: "ada@example.com" }), false),
      "ada@example.com",
    );
  } finally {
    if (previous === undefined) delete process.env.VICTOR_USERS;
    else process.env.VICTOR_USERS = previous;
  }
});

test("an unknown email is not treated as the local test record", () => {
  assert.equal(signedInUser(auth({ authenticator: "victor-email", principalId: "ada@example.com" }), false), undefined);
});

test("an uploaded resume waits until the interview is saved, then fills an empty resume", async () => {
  const previous = process.env.VICTOR_DATA_KEY;
  process.env.VICTOR_DATA_KEY = randomBytes(32).toString("base64");
  try {
    const kv = memoryKv();
    const resume = "Pharmacy technician since 2003. Personal banker with written operating procedures.";
    const waiting = await storeResumeText(kv, LOCAL_TEST_ID, resume);
    assert.equal(waiting.waitingForInterview, true);
    assert.equal(await storedResumeText(kv, LOCAL_TEST_ID), resume);
    assert.equal(await consumeResumeText(kv, LOCAL_TEST_ID, ""), resume);
    await saveProfile(kv, LOCAL_TEST_ID, profile());
    const attached = await storeResumeText(kv, LOCAL_TEST_ID, resume);
    assert.equal(attached.waitingForInterview, false);
    assert.equal(await consumeResumeText(kv, LOCAL_TEST_ID, ""), "");
    assert.equal(await storedResumeText(kv, LOCAL_TEST_ID), resume);
  } finally {
    if (previous === undefined) delete process.env.VICTOR_DATA_KEY;
    else process.env.VICTOR_DATA_KEY = previous;
  }
});

function profile(): Profile {
  return {
    answers: ["one"],
    ratings: [3],
    scores: { R: 1, I: 1, A: 1, S: 1, E: 1, C: 1 },
    code: "RIC",
    letters: ["R", "I", "C"],
    families: [],
    onetTitles: [],
    resumeText: "",
    headline: "Operator",
    location: "Sequim, Washington",
    workMode: "remote",
    yearsExperience: 20,
    incomeFloor: "50000",
    nonnegotiables: "no nights",
  };
}

function memoryKv() {
  const map = new Map<string, unknown>();
  return {
    async get(key: string) {
      return map.get(key);
    },
    async put(key: string, value: unknown) {
      map.set(key, value);
    },
    async delete(key: string) {
      map.delete(key);
    },
  };
}
