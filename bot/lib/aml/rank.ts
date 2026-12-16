import { amlRules, type AmlRules } from "./rules.js";
import { calendarAgeDays } from "./dates.js";
import { hardFilter, tenureLabel, type FilterOutcome } from "./filters.js";
import type { Opening } from "./types.js";

const DUTY_HITS: { pattern: RegExp; evidenceId: string; exact: boolean }[] = [
  { pattern: /\bfraud\b|\bscam\b|\bexploitation\b/, evidenceId: "keybank", exact: true },
  { pattern: /\bescalat/, evidenceId: "keybank", exact: true },
  { pattern: /\bcip\b|\bedd\b|\bdocv/, evidenceId: "keybank", exact: true },
  { pattern: /\batm\b/, evidenceId: "keybank", exact: true },
  { pattern: /\bclaims?\b|\badjudicat/, evidenceId: "lni", exact: true },
  { pattern: /\bdiscrepanc/, evidenceId: "lni", exact: true },
  { pattern: /\bosint\b/, evidenceId: "lni", exact: true },
  { pattern: /\bidentity\b|\bselfie\b/, evidenceId: "lni", exact: true },
  { pattern: /\bpharmacy\b|\bicd-?\d/, evidenceId: "pharmacy", exact: false },
  { pattern: /\bjira\b/, evidenceId: "ago", exact: false },
];

export type Recommendation = {
  id: string;
  employer: string;
  title: string;
  requisitionId: string;
  pathway: string;
  applicationUrl: string;
  discoveryUrl: string;
  verificationUrl: string;
  publishedAt: string;
  publishedEvidence: string;
  ageDays: number | null;
  verifiedNew: boolean;
  olderReason: string;
  salary: string;
  payFloor: string;
  payFlag: string;
  employment: string;
  arrangement: string;
  washington: string;
  hybrid: string;
  experience: string;
  education: string;
  qualificationScore: number;
  qualificationBand: string;
  qualificationBreakdown: string;
  interviewScore: number;
  interviewNote: string;
  fit: string;
  gaps: string;
  resumeThemes: string[];
  approveLine: string;
};

type Scored = { opening: Opening; outcome: FilterOutcome; recommendation: Recommendation };

export function selectRecommendations(openings: Opening[], reportedIds: string[], now = new Date(), rules: AmlRules = amlRules): {
  recommendations: Recommendation[];
  notify: boolean;
} {
  const scored = openings
    .map((opening) => scoreOpening(opening, rules, now))
    .filter((entry): entry is Scored => entry !== undefined && entry.recommendation.qualificationScore >= 65);
  const reported = new Set(reportedIds);
  const fresh = scored
    .filter((entry) => entry.recommendation.verifiedNew && !reported.has(entry.opening.id))
    .sort(byScore);
  const covered = new Set(fresh.map((entry) => entry.recommendation.pathway));
  const older = scored
    .filter((entry) => !entry.recommendation.verifiedNew && entry.recommendation.qualificationScore >= 85 && !reported.has(entry.opening.id))
    .filter((entry) => !covered.has(entry.recommendation.pathway))
    .sort(byScore)
    .map((entry) => ({
      ...entry,
      recommendation: {
        ...entry.recommendation,
        olderReason: entry.recommendation.verifiedNew
          ? ""
          : "Kept as an older posting because it is still open, the qualification score is unusually strong, and no posting from the last 7 days covers this pathway.",
      },
    }));
  const recommendations = [...fresh, ...older].slice(0, 3).map((entry) => entry.recommendation);
  return { recommendations, notify: recommendations.length > 0 };
}

function byScore(left: Scored, right: Scored): number {
  return right.recommendation.qualificationScore - left.recommendation.qualificationScore || right.recommendation.interviewScore - left.recommendation.interviewScore;
}

export function scoreOpening(opening: Opening, rules: AmlRules = amlRules, now = new Date()): Scored | undefined {
  const outcome = hardFilter(opening, rules, now);
  if (!outcome.pass) return undefined;
  const text = `${opening.title}\n${opening.description}`;
  const hits = DUTY_HITS.filter((duty) => duty.pattern.test(text));
  const exact = hits.some((duty) => duty.exact);
  let qualification = 25 + Math.min(30, hits.length * 10);
  if (/\b0\s*-\s*3\b|\b[123]\+?\s*years\b|no numeric/i.test(outcome.experience) || /No numeric|about [123] years|preferred or equivalent/i.test(outcome.experience)) {
    qualification += 15;
  }
  if (!/required/i.test(outcome.education)) qualification += 10;
  if (outcome.payFlag === "") qualification += 10;
  else qualification += 4;
  const age = calendarAgeDays(opening.publishedAt, now);
  const verifiedNew = opening.publishedEvidence !== "first-seen" && age !== null && age >= 0 && age <= 7;
  if (verifiedNew) qualification += 5;
  if (/sar (?:filing|narrative)|kyc (?:case )?ownership|aml alert/i.test(text)) qualification -= 20;
  if (hits.length < 2) qualification = Math.min(qualification, 64);
  qualification = clamp(qualification);
  const interview = clamp(Math.round(qualification * 0.55 + (verifiedNew ? 18 : 8) + (outcome.washington.startsWith("U.S. remote and Washington") || outcome.washington === "hybrid" ? 12 : 4) + (outcome.payFlag === "" ? 8 : 0)));
  const gaps = gapNotes(text, hits.length);
  const themes = rules.evidence.map((item) => `${tenureLabel(item, now)}. ${item.kind}. ${item.duties.join("; ")}`.trim());
  return {
    opening,
    outcome,
    recommendation: {
      id: opening.id,
      employer: opening.employer,
      title: opening.title,
      requisitionId: opening.requisitionId,
      pathway: outcome.pathway,
      applicationUrl: opening.applicationUrl,
      discoveryUrl: opening.discoveryUrl,
      verificationUrl: opening.verificationUrl || opening.applicationUrl,
      publishedAt: opening.publishedAt,
      publishedEvidence: opening.publishedEvidence,
      ageDays: age,
      verifiedNew,
      olderReason: "",
      salary: outcome.pay,
      payFloor: outcome.pathway === "bridge" ? `$${rules.pay.bridgeFloor.toLocaleString("en-US")} bridge floor` : `$${rules.pay.standardFloor.toLocaleString("en-US")} standard floor`,
      payFlag: outcome.payFlag,
      employment: outcome.employment,
      arrangement: outcome.hybrid !== "" ? "Hybrid" : "U.S. remote",
      washington: outcome.washington,
      hybrid: outcome.hybrid,
      experience: outcome.experience,
      education: outcome.education,
      qualificationScore: qualification,
      qualificationBand: band(qualification),
      qualificationBreakdown: `${hits.length} verified duty overlap${hits.length === 1 ? "" : "s"}, treated as ${exact ? "exact" : "transferable"} fit. Required and preferred items were scored separately. ${outcome.flags.join(" ")}`.trim(),
      interviewScore: interview,
      interviewNote: `Heuristic, not a count of applicants. Main drivers: duty overlap, ${verifiedNew ? "a posting from the last 7 days" : "posting age"}, Washington status, and the pay flag.`,
      fit: exact ? "Exact overlap with verified KeyBank or L&I duties." : "Transferable overlap only. Coursework is not treated as AML case ownership.",
      gaps,
      resumeThemes: themes,
      approveLine: `Reply APPROVE ${opening.employer} ${opening.title} to create the tailored ATS resume and cover letter.`,
    },
  };
}

function gapNotes(text: string, hits: number): string {
  const gaps: string[] = [];
  if (hits < 2) gaps.push("Fewer than two verified duties show up in the posting.");
  if (/sar|kyc|aml alert/i.test(text)) gaps.push("No verified SAR, KYC, or AML-alert case ownership.");
  if (/\bbachelor/i.test(text)) gaps.push("Any bachelor's mention is preferred only when the filter allowed the role.");
  return gaps.join(" ") || "No extra credential gap was identified from the verified profile.";
}

function band(score: number): string {
  if (score >= 80) return "Strong";
  if (score >= 70) return "Competitive";
  if (score >= 65) return "Stretch";
  return "Below threshold";
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
