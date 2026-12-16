import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "Victor",
  description:
    "Say you're ready. I'll ask you 25 questions, one at a time, then turn your answers into a career profile. Each person has their own private record. Nothing is sent until you approve it.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  // Built-in shell and file tools stay off. Job text is untrusted, and the
  // resume lives in host storage rather than on the session disk.
  tools: [],
  hosting: {
    egressDomains: [
      "jobicy.com",
      "remotive.com",
      "remoteok.com",
      "weworkremotely.com",
      "himalayas.app",
      "data.usajobs.gov",
      "www.usajobs.gov",
      "*.greenhouse.io",
      "oscarhealth.com",
      "*.lever.co",
      "*.ashbyhq.com",
      "*.workable.com",
      "*.myworkdayjobs.com",
      "*.smartrecruiters.com",
      "*.icims.com",
      "*.jobvite.com",
      "*.breezy.hr",
      "*.bamboohr.com",
      "*.recruitee.com",
      "services.onetcenter.org",
      "api.notion.com",
      "accounts.google.com",
      "oauth2.googleapis.com",
      "openidconnect.googleapis.com",
      "login.microsoftonline.com",
      "graph.microsoft.com",
    ],
    secretNames: [
      "NOTION_TOKEN",
      "VICTOR_DATA_KEY",
      "VICTOR_USERS",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "MICROSOFT_CLIENT_ID",
      "MICROSOFT_CLIENT_SECRET",
      "USAJOBS_API_KEY",
      "USAJOBS_EMAIL",
    ],
  },
});
