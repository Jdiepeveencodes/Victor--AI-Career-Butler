import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

const COOKIE = "victor_auth";

export type OauthTicket = {
  kind: "oauth";
  provider: "google" | "microsoft";
  state: string;
  verifier: string;
  exp: number;
};

export type SessionTicket = {
  kind: "session";
  email: string;
  exp: number;
};

export type AuthTicket = OauthTicket | SessionTicket;

export function sealTicket(ticket: AuthTicket): string {
  const payload = Buffer.from(JSON.stringify(ticket), "utf8").toString("base64url");
  const mac = createHmac("sha256", macKey()).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function openTicket(value: string): AuthTicket | undefined {
  const dot = value.indexOf(".");
  if (dot <= 0) return undefined;
  const payload = value.slice(0, dot);
  const mac = value.slice(dot + 1);
  const expected = createHmac("sha256", macKey()).update(payload).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return undefined;
  }
  if (!isTicket(parsed) || parsed.exp < Date.now()) return undefined;
  return parsed;
}

export function readAuthCookie(header: string | null): AuthTicket | undefined {
  if (header === null || header === "") return undefined;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0 || trimmed.slice(0, eq) !== COOKIE) continue;
    try {
      return openTicket(decodeURIComponent(trimmed.slice(eq + 1)));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function writeAuthCookie(ticket: AuthTicket, maxAgeSeconds: number): string {
  return `${COOKIE}=${encodeURIComponent(sealTicket(ticket))}; HttpOnly; SameSite=Lax; Path=/victor; Max-Age=${maxAgeSeconds}`;
}

export function clearAuthCookie(): string {
  return `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/victor; Max-Age=0`;
}

function macKey(): Buffer {
  const raw = process.env.VICTOR_DATA_KEY?.trim() ?? "";
  if (raw === "") throw new Error("VICTOR_DATA_KEY is not set.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("VICTOR_DATA_KEY must be 32 bytes of base64.");
  return Buffer.from(hkdfSync("sha256", key, Buffer.from("victor"), "session-cookie", 32));
}

function isTicket(value: unknown): value is AuthTicket {
  if (typeof value !== "object" || value === null) return false;
  const ticket = value as { kind?: unknown; exp?: unknown };
  if (typeof ticket.exp !== "number") return false;
  if (ticket.kind === "session") return typeof (value as { email?: unknown }).email === "string";
  if (ticket.kind !== "oauth") return false;
  const oauth = value as { provider?: unknown; state?: unknown; verifier?: unknown };
  return (
    (oauth.provider === "google" || oauth.provider === "microsoft") &&
    typeof oauth.state === "string" &&
    typeof oauth.verifier === "string"
  );
}
