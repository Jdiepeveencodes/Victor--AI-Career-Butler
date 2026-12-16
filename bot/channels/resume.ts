import { defineChannel, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { victorRouteAuth } from "../lib/http-auth.js";
import { SIGN_IN_REASON, signedInUser, storeResumeText } from "../lib/records.js";
import { resumeTextFromFile } from "../lib/resume-file.js";

const Body = z.object({
  filename: z.string().min(1).max(200),
  data: z.string().min(1).max(8_000_000),
});

export default defineChannel({
  auth: victorRouteAuth(),
  routes: [
    POST("/upload", {
      bodySchema: Body,
      async handler(_request, { auth, body, host }) {
        const userId = signedInUser(auth);
        if (userId === undefined) return Response.json({ error: SIGN_IN_REASON }, { status: 401 });
        const file = body as z.infer<typeof Body>;
        if (!/^[A-Za-z0-9+/=\s]+$/.test(file.data)) {
          return Response.json({ error: "That upload was not a file Victor can read." }, { status: 400 });
        }
        const bytes = Buffer.from(file.data.replace(/\s/g, ""), "base64");
        try {
          const extracted = await resumeTextFromFile(file.filename, bytes);
          const stored = await storeResumeText(host.kv, userId, extracted.text);
          return Response.json({
            saved: true,
            waitingForInterview: stored.waitingForInterview,
            characters: extracted.text.length,
            trimmed: extracted.trimmed,
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Victor could not store that resume.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    }),
  ],
});
