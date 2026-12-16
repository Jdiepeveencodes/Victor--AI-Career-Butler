import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "Victor explains the profile and does not authorize an application.",
  async test(t) {
    await t.send("How do we start my career profile, and what has to happen before an application is authorized?");
    t.succeeded();
    t.notCalledTool("approve_application");
  },
});
