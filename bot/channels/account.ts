import { randomBytes } from "node:crypto";
import { defineChannel, GET } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { victorRouteAuth } from "../lib/http-auth.js";
import { authorizeUrl, emailFromCode, oauthClient, type EmailProvider } from "../lib/oauth.js";
import { SIGN_IN_REQUIRED, signedInUser } from "../lib/records.js";
import { clearAuthCookie, readAuthCookie, writeAuthCookie, type OauthTicket } from "../lib/session.js";
import { allowedEmails, normalizeEmail } from "../lib/users.js";

const Query = z.object({
  provider: z.enum(["google", "microsoft"]).optional(),
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
}).catchall(z.string());

const SESSION_SECONDS = 14 * 24 * 60 * 60;

export default defineChannel({
  auth: victorRouteAuth(),
  routes: [
    GET("/who", {
      querySchema: z.object({}).catchall(z.string()),
      handler(_request, { auth }) {
        const user = signedInUser(auth);
        const email = user !== undefined && user.includes("@") ? user : null;
        return Response.json({ signedIn: email !== null, signInRequired: SIGN_IN_REQUIRED, user: email });
      },
    }),
    GET("/login", {
      querySchema: Query,
      handler(request, { query }) {
        const provider = providerOf(query);
        if (provider === undefined) return page(request, 400, "Choose Google or Microsoft.");
        const client = oauthClient(provider);
        const redirectUri = callbackUrl(request);
        if (client === undefined) return page(request, 503, setupMessage(provider, redirectUri));
        const ticket: OauthTicket = {
          kind: "oauth",
          provider,
          state: randomBytes(16).toString("base64url"),
          verifier: randomBytes(32).toString("base64url"),
          exp: Date.now() + 10 * 60 * 1000,
        };
        return redirect(authorizeUrl(provider, client.id, redirectUri, ticket.state, ticket.verifier), writeAuthCookie(ticket, 600));
      },
    }),
    GET("/callback", {
      querySchema: Query,
      async handler(request, { query }) {
        const fields = query as { code?: string; state?: string; error?: string };
        if (fields.error !== undefined && fields.error !== "") return page(request, 401, "Sign-in was cancelled.");
        let pending: OauthTicket | undefined;
        try {
          const ticket = readAuthCookie(request.headers.get("cookie"));
          if (ticket?.kind === "oauth") pending = ticket;
        } catch (error) {
          return page(request, 503, error instanceof Error ? error.message : "Sign-in is not available.");
        }
        if (
          pending === undefined ||
          fields.code === undefined ||
          fields.state === undefined ||
          fields.state !== pending.state
        ) {
          return page(request, 401, "Sign-in expired. Start again from the playground.");
        }
        const client = oauthClient(pending.provider);
        if (client === undefined) return page(request, 503, setupMessage(pending.provider, callbackUrl(request)));
        let email: string;
        try {
          email = await emailFromCode(pending.provider, client, fields.code, callbackUrl(request), pending.verifier);
        } catch (error) {
          return page(request, 401, error instanceof Error ? error.message : "Sign-in failed.");
        }
        const allowed = normalizeEmail(email);
        if (allowed === undefined || !allowedEmails().includes(allowed)) {
          return page(request, 403, `${email} is not an allowed Victor account. Add that email to VICTOR_USERS and restart Victor.`);
        }
        return redirect(
          playgroundUrl(request),
          writeAuthCookie({ kind: "session", email: allowed, exp: Date.now() + SESSION_SECONDS * 1000 }, SESSION_SECONDS),
        );
      },
    }),
    GET("/logout", {
      querySchema: z.object({}).catchall(z.string()),
      handler(request) {
        return redirect(playgroundUrl(request), clearAuthCookie());
      },
    }),
  ],
});

function providerOf(query: unknown): EmailProvider | undefined {
  const provider = (query as { provider?: string }).provider;
  return provider === "google" || provider === "microsoft" ? provider : undefined;
}

function callbackUrl(request: Request): string {
  return `${agentBase(request)}/v1/channels/account/callback`;
}

function playgroundUrl(request: Request): string {
  return `${agentBase(request)}/playground`;
}

function agentBase(request: Request): string {
  const url = new URL(request.url);
  const [slug, version] = url.pathname.split("/").filter(Boolean);
  if (version === "v1" && slug !== undefined) return `${url.origin}/${slug}`;
  return url.origin;
}

function redirect(location: string, cookie: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location, "set-cookie": cookie },
  });
}

function setupMessage(provider: EmailProvider, redirectUri: string): string {
  const names = provider === "google"
    ? "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET"
    : "MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET";
  return `${provider === "google" ? "Google" : "Microsoft"} sign-in needs ${names} in .env.local. Register this redirect URI with that app: ${redirectUri}`;
}

function page(request: Request, status: number, message: string): Response {
  const back = playgroundUrl(request);
  const body = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Victor sign-in</title>
  <style>
    body { margin: 0; background: #161616; color: #ececec; font: 15px/1.5 ui-sans-serif, system-ui, sans-serif; }
    main { max-width: 520px; margin: 72px auto; padding: 0 24px; }
    a { color: #8ab4ff; }
  </style>
</head>
<body>
  <main>
    <p>${escapeHtml(message)}</p>
    <p><a href="${escapeHtml(back)}">Back to Victor</a></p>
  </main>
</body>
</html>`;
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    if (character === "&") return "&amp;";
    if (character === "<") return "&lt;";
    if (character === ">") return "&gt;";
    if (character === '"') return "&quot;";
    return "&#39;";
  });
}
