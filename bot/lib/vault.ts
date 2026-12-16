import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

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
  const raw = process.env.VICTOR_DATA_KEY?.trim() ?? "";
  if (raw === "") {
    throw new Error("VICTOR_DATA_KEY is not set. Add a 32-byte key to .env.local and restart Victor.");
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("VICTOR_DATA_KEY must be 32 bytes of base64.");
  return key;
}
