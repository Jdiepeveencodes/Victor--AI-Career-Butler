import { defineChannel, GET } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { documentDocx, documentFilename } from "../lib/docx.js";
import { victorRouteAuth } from "../lib/http-auth.js";
import { loadApplication, SIGN_IN_REASON, signedInUser } from "../lib/records.js";

export default defineChannel({
  auth: victorRouteAuth(),
  routes: [
    GET("/file", {
      querySchema: z.object({
        jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
        kind: z.enum(["resume", "cover"]),
      }),
      async handler(_request, { auth, query, host }) {
        const userId = signedInUser(auth);
        if (userId === undefined) return Response.json({ error: SIGN_IN_REASON }, { status: 401 });
        const record = await loadApplication(host.kv, userId, query.jobId);
        if (record === undefined) return Response.json({ error: "That application is not stored." }, { status: 404 });
        const text = query.kind === "cover" ? record.coverLetter : record.tailoredResume;
        if (text === null || text.trim() === "") {
          return Response.json({ error: "That document was not created for this job." }, { status: 404 });
        }
        const filename = documentFilename(record.company, record.title, query.kind);
        return new Response(new Uint8Array(documentDocx(text)), {
          headers: {
            "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "content-disposition": `attachment; filename="${filename}"`,
          },
        });
      },
    }),
  ],
});
