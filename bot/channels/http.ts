import { httpChannel } from "@grok/agent-sdk/channels";
import { victorRouteAuth } from "../lib/http-auth.js";

// A matching bearer token is that person, including from this PC.
// A missing token on loopback can still open the playground, and tools then refuse to store personal records.
// A wrong token does not become the shared local identity.
export default httpChannel({
  auth: victorRouteAuth(),
});
