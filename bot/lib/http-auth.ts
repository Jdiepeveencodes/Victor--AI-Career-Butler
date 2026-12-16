import { localDevStrict, type AuthPolicy } from "@grok/agent-sdk/channels";
import { readAuthCookie } from "./session.js";
import { allowedEmails, normalizeEmail } from "./users.js";

export function victorRouteAuth(): AuthPolicy[] {
  return [sessionCookieAuth(), localDevStrict()];
}

function sessionCookieAuth(): AuthPolicy {
  return (request) => {
    let ticket;
    try {
      ticket = readAuthCookie(request.headers.get("cookie"));
    } catch {
      return null;
    }
    if (ticket === undefined || ticket.kind !== "session") return null;
    const email = normalizeEmail(ticket.email);
    if (email === undefined || !allowedEmails().includes(email)) return null;
    return {
      authenticator: "victor-email",
      principalId: email,
      principalType: "user",
      label: email,
    };
  };
}
