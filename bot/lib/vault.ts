import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PREFIX = "enc:v1:";

export function seal(value: unknown): string {
  const key = dataKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

export function openSeal(stored: unknown): unknown {
  if (typeof stored !== "string" || !stored.startsWith(PREFIX)) return undefined;
  const packed = Buffer.from(stored.slice(PREFIX.length), "base64");
  if (packed.length < 28) throw new Error("A saved record is truncated.");
  const decipher = createDecipheriv("aes-256-gcm", dataKey(), packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  try {
    const plaintext = Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]);
    return JSON.parse(plaintext.toString("utf8")) as unknown;
  } catch {
    throw new Error("VICTOR_DATA_KEY cannot open a saved record. The key does not match the data.");
  }
}

function dataKey(): Buffer {
  let raw = process.env.VICTOR_DATA_KEY?.trim() ?? "";
  if (raw === "") {
    raw = materializeDataKey(join(process.cwd(), ".env.local"));
    process.env.VICTOR_DATA_KEY = raw;
  }
  return decodeDataKey(raw);
}

export function decodeDataKey(raw: string): Buffer {
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("VICTOR_DATA_KEY must be 32 bytes of base64.");
  return key;
}

/** Read a 32-byte key from an env file, or create one and store it there. */
export function materializeDataKey(envPath: string): string {
  let text = "";
  try {
    text = readFileSync(envPath, "utf8");
  } catch {
    text = "";
  }
  const current = envValue(text, "VICTOR_DATA_KEY");
  if (current !== undefined && current !== "") return decodeDataKey(current).toString("base64");
  const created = randomBytes(32).toString("base64");
  writeFileSync(envPath, upsertEnv(text, "VICTOR_DATA_KEY", created), { mode: 0o600 });
  try {
    chmodSync(envPath, 0o600);
  } catch {
    // The file is already written. A filesystem that rejects chmod still keeps the key.
  }
  return created;
}

function envValue(text: string, name: string): string | undefined {
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0 || trimmed.slice(0, eq).trim() !== name) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

function upsertEnv(text: string, name: string, value: string): string {
  const lines = text === "" ? [] : text.split("\n");
  let replaced = false;
  const next = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) return line;
    const eq = trimmed.indexOf("=");
    if (eq < 0 || trimmed.slice(0, eq).trim() !== name) return line;
    replaced = true;
    return `${name}=${value}`;
  });
  if (!replaced) {
    if (next.length > 0 && next[next.length - 1] === "") next.pop();
    next.push(`${name}=${value}`);
  }
  return `${next.join("\n").replace(/\n+$/, "")}\n`;
}
