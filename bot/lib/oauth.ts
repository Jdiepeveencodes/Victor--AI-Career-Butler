import { createHash } from "node:crypto";
import { normalizeEmail } from "./users.js";

export type EmailProvider = "google" | "microsoft";

type Client = { id: string; secret: string };

export function oauthClient(provider: EmailProvider): Client | undefined {
  const idName = provider === "google" ? "GOOGLE_CLIENT_ID" : "MICROSOFT_CLIENT_ID";
  const secretName = provider === "google" ? "GOOGLE_CLIENT_SECRET" : "MICROSOFT_CLIENT_SECRET";
  const id = process.env[idName]?.trim() ?? "";
  const secret = process.env[secretName]?.trim() ?? "";
  if (id === "" || secret === "") return undefined;
  return { id, secret };
}

export function authorizeUrl(provider: EmailProvider, clientId: string, redirectUri: string, state: string, verifier: string): string {
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL(provider === "google"
    ? "https://accounts.google.com/o/oauth2/v2/auth"
    : "https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  if (provider === "microsoft") url.searchParams.set("response_mode", "query");
  return url.toString();
}

export async function emailFromCode(
  provider: EmailProvider,
  client: Client,
  code: string,
  redirectUri: string,
  verifier: string,
): Promise<string> {
  const tokenUrl = provider === "google"
    ? "https://oauth2.googleapis.com/token"
    : "https://login.microsoftonline.com/common/oauth2/v2.0/token";
  const tokenResponse = await fetch(tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: client.id,
      client_secret: client.secret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const tokenBody: unknown = await tokenResponse.json().catch(() => undefined);
  const accessToken = readString(tokenBody, "access_token");
  if (!tokenResponse.ok || accessToken === undefined) {
    throw new Error("The email provider rejected the sign-in.");
  }
  const infoUrl = provider === "google"
    ? "https://openidconnect.googleapis.com/v1/userinfo"
    : "https://graph.microsoft.com/oidc/userinfo";
  const infoResponse = await fetch(infoUrl, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  const info: unknown = await infoResponse.json().catch(() => undefined);
  if (!infoResponse.ok) throw new Error("The email provider did not confirm the account.");
  return confirmedEmail(provider, info);
}

function confirmedEmail(provider: EmailProvider, info: unknown): string {
  const verified = readVerified(info);
  if (verified === false) throw new Error("That email address is not verified by the provider.");
  const email = normalizeEmail(readString(info, "email") ?? "");
  if (provider === "google") {
    if (email === undefined || verified !== true) {
      throw new Error("Google did not confirm a verified email address.");
    }
    return email;
  }
  const preferred = normalizeEmail(readString(info, "preferred_username") ?? "");
  const chosen = email ?? preferred;
  if (chosen === undefined) throw new Error("Microsoft did not confirm an email address.");
  return chosen;
}

function readString(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" && field.trim() !== "" ? field : undefined;
}

function readVerified(value: unknown): boolean | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const field = (value as { email_verified?: unknown }).email_verified;
  if (typeof field === "boolean") return field;
  if (field === "true") return true;
  if (field === "false") return false;
  return undefined;
}
