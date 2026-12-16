import { httpChannel } from "@grok/agent-sdk/channels";
import { victorRouteAuth } from "../lib/http-auth.js";

// A verified email is that person.
// During testing, this computer can store the questionnaire without Google or Microsoft.
// A wrong token does not become the local test record.
export default httpChannel({
  auth: victorRouteAuth(),
});
