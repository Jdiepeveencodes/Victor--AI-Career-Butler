import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { materializeDataKey, openSeal, seal } from "./vault.js";

test("a missing data key is created once and can open what it sealed", () => {
  const envPath = join(mkdtempSync(join(tmpdir(), "victor-key-")), ".env.local");
  const first = materializeDataKey(envPath);
  assert.equal(materializeDataKey(envPath), first);
  assert.match(readFileSync(envPath, "utf8"), /^VICTOR_DATA_KEY=\S+\n$/);
  const previous = process.env.VICTOR_DATA_KEY;
  process.env.VICTOR_DATA_KEY = first;
  try {
    assert.deepEqual(openSeal(seal({ ok: true })), { ok: true });
  } finally {
    if (previous === undefined) delete process.env.VICTOR_DATA_KEY;
    else process.env.VICTOR_DATA_KEY = previous;
  }
});

test("an empty key line is replaced and other lines stay", () => {
  const envPath = join(mkdtempSync(join(tmpdir(), "victor-key-")), ".env.local");
  writeFileSync(envPath, "NOTION_TOKEN=abc\nVICTOR_DATA_KEY=\n");
  materializeDataKey(envPath);
  const text = readFileSync(envPath, "utf8");
  assert.match(text, /NOTION_TOKEN=abc/);
  assert.match(text, /VICTOR_DATA_KEY=\S+/);
  assert.equal(text.split("VICTOR_DATA_KEY=").length, 2);
});
