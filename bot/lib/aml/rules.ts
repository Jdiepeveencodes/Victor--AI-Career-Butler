/**
 * Candidate rules, evidence, and the employer watchlist.
 * Edit this file to change floors, history, or which boards are polled.
 * Duties listed here are the only experience the ranker may cite.
 */

export type EvidenceKind = "direct" | "transferable" | "education" | "coursework";

export type EvidenceItem = {
  id: string;
  kind: EvidenceKind;
  label: string;
  start: string;
  end: string | null;
  duties: string[];
};

export type SubmittedApplication = {
  employer: string;
  requisitionId: string;
  title: string;
};

export type WatchEmployer =
  | { employer: string; kind: "greenhouse"; token: string }
  | { employer: string; kind: "lever"; site: string }
  | { employer: string; kind: "ashby"; board: string }
  | { employer: string; kind: "unconfigured"; reason: string };

export type LeadSource = {
  name: string;
  mode: "feed" | "unavailable";
  reason?: string;
};

export type PayException = {
  employer: string;
  title: string;
  requisitionId: string;
  hourlyMin: number;
  hourlyMax: number;
};

export const amlRules = {
  home: {
    city: "Sequim",
    region: "WA",
    latitude: 48.0795,
    longitude: -123.1015,
    hybridMiles: 30,
  },
  pay: {
    standardFloor: 60_000,
    standardStretchMax: 65_000,
    bridgeFloor: 50_000,
    bridgeStretchMax: 55_000,
    fullTimeHours: 2080,
  },
  exceptions: [
    {
      employer: "Figure Lending",
      title: "Financial Crimes Associate",
      requisitionId: "8873056002",
      hourlyMin: 28.46,
      hourlyMax: 42.69,
    },
  ] satisfies PayException[],
  history: {
    declinedEmployers: ["Flex"],
    declinedRequisitions: [] as string[],
    submitted: [{ employer: "Topstep", requisitionId: "", title: "" }] satisfies SubmittedApplication[],
  },
  evidence: [
    {
      id: "keybank",
      kind: "direct",
      label: "KeyBank personal banking",
      start: "2026-02-23",
      end: null,
      duties: [
        "Branch CIP and EDD support",
        "DocV1.0 and DocV2.0",
        "Fraud, scam, and exploitation escalation",
        "Weekly ATM reconciliation of roughly $80,000–$100,000",
      ],
    },
    {
      id: "lni",
      kind: "direct",
      label: "WA L&I claims adjudication",
      start: "2023-04-01",
      end: "2023-11-30",
      duties: [
        "About 200–300 regulated claims",
        "Identity document and selfie verification-result review",
        "Discrepancy investigation",
        "OSINT",
        "Case documentation",
      ],
    },
    {
      id: "pharmacy",
      kind: "transferable",
      label: "Pharmacy fraud indicators",
      start: "",
      end: null,
      duties: ["Pharmacy fraud indicators", "Medical terminology and ICD-9/10 review"],
    },
    {
      id: "ago",
      kind: "transferable",
      label: "AGO technical incident investigation",
      start: "",
      end: null,
      duties: ["Technical incident investigation", "Jira"],
    },
    {
      id: "degree",
      kind: "education",
      label: "Associate degree in Criminal Justice",
      start: "",
      end: null,
      duties: [],
    },
    {
      id: "skillup",
      kind: "coursework",
      label: "SkillUp AML and Transaction Compliance Specialization",
      start: "2026-11-01",
      end: "2026-11-30",
      duties: ["AML and transaction compliance coursework"],
    },
  ] satisfies EvidenceItem[],
  watchlist: [
    { employer: "Oscar Health", kind: "greenhouse", token: "oscar" },
    { employer: "Karat", kind: "greenhouse", token: "karat" },
    {
      employer: "UHG/Optum",
      kind: "unconfigured",
      reason: "No public Greenhouse, Lever, or Ashby board. The Workday career endpoint refused access.",
    },
    {
      employer: "Centene",
      kind: "unconfigured",
      reason: "No public Greenhouse, Lever, or Ashby board. The Workday career endpoint refused access.",
    },
    {
      employer: "Empower",
      kind: "unconfigured",
      reason: "No public Greenhouse, Lever, or Ashby board is configured.",
    },
    {
      employer: "Gainwell",
      kind: "unconfigured",
      reason: "No public Greenhouse, Lever, or Ashby board is configured.",
    },
    {
      employer: "Conduent",
      kind: "unconfigured",
      reason: "No public Greenhouse, Lever, or Ashby board is configured.",
    },
    {
      employer: "The Cigna Group",
      kind: "unconfigured",
      reason: "No public Greenhouse, Lever, or Ashby board. The Workday career endpoint refused access.",
    },
    {
      employer: "Sentara",
      kind: "unconfigured",
      reason: "No public Greenhouse, Lever, or Ashby board is configured.",
    },
  ] as WatchEmployer[],
  leads: [
    { name: "Jobicy", mode: "feed" },
    { name: "Remotive", mode: "feed" },
    { name: "Remote OK", mode: "feed" },
    { name: "We Work Remotely", mode: "feed" },
    { name: "Himalayas", mode: "feed" },
    { name: "USAJobs", mode: "feed" },
    { name: "DailyRemote", mode: "unavailable", reason: "The site is HTML only. No documented listing feed." },
    { name: "LinkedIn Jobs", mode: "unavailable", reason: "No authorized integration or search-index provider is configured." },
    { name: "Indeed", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "Built In", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "SimplyHired", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "Wellfound", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "Notify Careers", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "Roles Directory", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "GetCareerBeyond", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "Remoote", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "AAPC Jobs", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "Second Summit", mode: "unavailable", reason: "No documented public listing interface." },
    { name: "web-search", mode: "unavailable", reason: "No search provider is configured in this project." },
  ] satisfies LeadSource[],
};

export type AmlRules = typeof amlRules;
