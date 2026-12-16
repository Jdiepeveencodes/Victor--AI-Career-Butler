import { httpChannel, HttpSessionAdmitError } from "@grok/agent-sdk/channels";
import { victorRouteAuth } from "../lib/http-auth.js";
import { admitMessage } from "../lib/scope.js";

// A verified email is that person.
// During testing, this computer can store the questionnaire without Google or Microsoft.
// A wrong token does not become the local test record.
export default httpChannel({
  auth: victorRouteAuth(),
  onMessage(message, info) {
    const decision = admitMessage(info.auth?.principalId ?? "local", message);
    if (decision.action === "allow") return message;
    throw new HttpSessionAdmitError(decision.message);
  },
});
