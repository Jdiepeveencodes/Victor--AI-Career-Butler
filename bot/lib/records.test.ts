import assert from "node:assert/strict";
import test from "node:test";
import { LOCAL_TEST_ID, signedInUser } from "./records.js";
import type { AuthContext } from "@grok/agent-sdk";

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
