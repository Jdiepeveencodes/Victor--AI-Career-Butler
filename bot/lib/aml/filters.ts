import { amlRules, type AmlRules, type EvidenceItem } from "./rules.js";
import { calendarAgeDays, monthsBetween } from "./dates.js";
import { normalize } from "./dedupe.js";
import type { Opening, Pathway } from "./types.js";

const PATHWAY_AML = /\baml\b|\bbsa\b|\bkyc\b|financial crime|sanction|transaction monitor/i;
const PATHWAY_FRAUD = /\bfraud\b|\bsiu\b|\bdispute/i;
const PATHWAY_BRIDGE = /\bclaims?\b|\binvestigator\b|\badjudicat/i;
const BAD_EMPLOYMENT = /\b(temporary|fixed[- ]term|staffing|consult(?:ant|ing)|seasonal|commission[- ]only|on[- ]call|intern(?:ship)?|part[- ]time|per diem|1099|contract(?:or)?)\b/i;
const FULL_TIME = /\bfull[- ]time\b|\bpermanent\b/i;
const OTHER_STATE = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|west virginia|wisconsin|wyoming)\b/i;

const CITIES: Record<string, { latitude: number; longitude: number }> = {
  sequim: { latitude: 48.0795, longitude: -123.1015 },
  "port angeles": { latitude: 48.1181, longitude: -123.4307 },
  "port townsend": { latitude: 48.117, longitude: -122.7604 },
  forks: { latitude: 47.9504, longitude: -124.3854 },
  poulsbo: { latitude: 47.7359, longitude: -122.6465 },
  silverdale: { latitude: 47.6445, longitude: -122.6949 },
  bremerton: { latitude: 47.5673, longitude: -122.6326 },
  seattle: { latitude: 47.6062, longitude: -122.3321 },
  bellevue: { latitude: 47.6101, longitude: -122.2015 },
  everett: { latitude: 47.979, longitude: -122.2021 },
  tacoma: { latitude: 47.2529, longitude: -122.4443 },
  olympia: { latitude: 47.0379, longitude: -122.9007 },
  spokane: { latitude: 47.6588, longitude: -117.426 },
  bellingham: { latitude: 48.7519, longitude: -122.4787 },
  "washington dc": { latitude: 38.9072, longitude: -77.0369 },
};

export type FilterOutcome = {
  pass: boolean;
  reason: string;
  flags: string[];
  washington: string;
  hybrid: string;
  employment: string;
  pay: string;
  payFlag: string;
  experience: string;
  education: string;
  pathway: Pathway;
};

export function pathwayFor(title: string, description: string): Pathway {
  const text = `${title} ${description.slice(0, 400)}`;
  if (PATHWAY_AML.test(text)) return "aml";
  if (PATHWAY_FRAUD.test(text)) return "fraud";
  if (PATHWAY_BRIDGE.test(text)) return "bridge";
  return "other";
}

export function hardFilter(opening: Opening, rules?: AmlRules, now = new Date()): FilterOutcome {
  const activeRules = rules ?? amlRules;
  const pathway = opening.pathway === "other" ? pathwayFor(opening.title, opening.description) : opening.pathway;
  const text = `${opening.title}\n${opening.commitment}\n${opening.location}\n${opening.description}`;
  const flags: string[] = [];
  const fail = (reason: string, extra: Partial<FilterOutcome> = {}): FilterOutcome => ({
    pass: false,
    reason,
    flags,
    washington: extra.washington ?? "",
    hybrid: extra.hybrid ?? "",
    employment: extra.employment ?? "",
    pay: extra.pay ?? "",
    payFlag: extra.payFlag ?? "",
    experience: extra.experience ?? "",
    education: extra.education ?? "",
    pathway,
  });

  if (opening.active === false) return fail(opening.activeEvidence || "The employer page is closed.");
  if (opening.active === null) return fail("The employer page was not opened.");
  if (!opening.directEmployerLink || opening.applicationUrl.trim() === "") {
    return fail("No direct employer application link.");
  }
  if (alreadyClosed(opening, activeRules)) return fail("The employer or requisition is declined, closed, or already submitted.");
  if (/\bflex\b/i.test(`${opening.employer} ${opening.title} ${opening.commitment}`)) {
    return fail("Flex roles are excluded.");
  }
  if (BAD_EMPLOYMENT.test(`${opening.title} ${opening.commitment} ${opening.description.slice(0, 800)}`)) {
    return fail("The posting is not permanent full-time.");
  }
  const employment = FULL_TIME.test(text) ? "Permanent full-time language is on the posting." : "";
  if (employment === "") return fail("Permanent full-time status is not shown on the posting.");

  const place = workArrangement(opening, text, activeRules);
  if (place.reject !== "") return fail(place.reject, { washington: place.washington, hybrid: place.hybrid, employment });

  const experience = experienceDecision(text);
  if (experience.reject !== "") return fail(experience.reject, { ...place, employment, experience: experience.note });

  const education = educationDecision(text);
  if (education.reject !== "") {
    return fail(education.reject, { ...place, employment, experience: experience.note, education: education.note });
  }
  if (education.flag !== "") flags.push(education.flag);

  const paid = payDecision(opening, pathway, activeRules);
  if (!paid.ok) {
    return fail(paid.reason, {
      ...place,
      employment,
      experience: experience.note,
      education: education.note,
      pay: paid.range,
      payFlag: paid.flag,
    });
  }
  if (paid.flag !== "") flags.push(paid.flag);

  if (pathway === "other") return fail("The role is outside the AML, fraud, and investigative pathways.");
  if (pathway === "bridge" && !casework(text)) {
    return fail("The bridge role does not show evidence review, discrepancy research, documentation, and a case decision.");
  }
  if (routineOps(opening.title, text) && !casework(text)) {
    return fail("The role is primarily calls, sales, data entry, or routing.");
  }

  const age = calendarAgeDays(opening.publishedAt, now);
  if (opening.publishedEvidence === "first-seen") {
    flags.push("Only first-seen is known. This is not a verified new posting.");
  } else if (age !== null && age > 7) {
    flags.push(`Published ${age} days ago.`);
  }

  return {
    pass: true,
    reason: "",
    flags,
    washington: place.washington,
    hybrid: place.hybrid,
    employment,
    pay: paid.range,
    payFlag: paid.flag,
    experience: experience.note,
    education: education.note,
    pathway,
  };
}

function alreadyClosed(opening: Opening, rules: AmlRules): boolean {
  const employer = normalize(opening.employer);
  if (rules.history.declinedEmployers.some((name) => employer.includes(normalize(name)))) return true;
  if (rules.history.declinedRequisitions.includes(opening.requisitionId)) return true;
  return rules.history.submitted.some((item) => {
    const sameEmployer = employer.includes(normalize(item.employer));
    if (!sameEmployer) return false;
    return item.requisitionId === "" || item.requisitionId === opening.requisitionId;
  });
}

function workArrangement(opening: Opening, text: string, rules: AmlRules): { reject: string; washington: string; hybrid: string } {
  const hybrid = /\bhybrid\b/i.test(text);
  const remote = /\bremote\b/i.test(`${opening.location} ${opening.title} ${text.slice(0, 500)}`);
  if (excludesWashington(text)) {
    return { reject: "The posting excludes Washington or requires residence in another state.", washington: "excluded", hybrid: "" };
  }
  if (hybrid || (/\bon-?site\b|\bin[- ]office\b/i.test(text) && !remote)) {
    const distance = nearestCity(text, rules);
    if (distance === undefined) {
      return { reject: "Hybrid or on-site distance from Sequim could not be verified.", washington: "unconfirmed", hybrid: "" };
    }
    const line = `${distance.miles.toFixed(1)} miles from Sequim, WA by city-centroid haversine (${distance.city}).`;
    if (distance.miles > rules.home.hybridMiles) {
      return { reject: `The worksite is ${line}`, washington: "hybrid", hybrid: line };
    }
    return { reject: "", washington: "hybrid", hybrid: line };
  }
  if (!remote && !/\bunited states\b|\busa\b|\bu\.s\b/i.test(text)) {
    return { reject: "The posting does not show a U.S. remote arrangement.", washington: "unconfirmed", hybrid: "" };
  }
  const mentionsWa = /\bwashington\b|\bwa\b/i.test(text) && !/washington,?\s+d\.?c/i.test(text);
  return {
    reject: "",
    washington: mentionsWa ? "U.S. remote and Washington is not excluded." : "U.S. remote. Washington eligibility is unconfirmed because the posting is silent.",
    hybrid: "",
  };
}

function excludesWashington(text: string): boolean {
  if (/washington,?\s+d\.?c/i.test(text) && /must (?:live|reside|be located|be based)/i.test(text)) return true;
  if (/exclud(?:e|ing) washington|except washington|not available in washington|washington residents (?:are )?not/i.test(text)) {
    return true;
  }
  const must = text.match(/must (?:live|reside|be located|be based|be a resident) in ([a-z .]+)/i);
  if (must?.[1] !== undefined && OTHER_STATE.test(must[1]) && !/\bwashington\b/i.test(must[1])) return true;
  return false;
}

function nearestCity(text: string, rules: AmlRules): { city: string; miles: number } | undefined {
  const haystack = text.toLowerCase();
  let best: { city: string; miles: number } | undefined;
  for (const [city, point] of Object.entries(CITIES)) {
    if (!haystack.includes(city)) continue;
    const miles = haversine(rules.home.latitude, rules.home.longitude, point.latitude, point.longitude);
    if (best === undefined || miles < best.miles) best = { city, miles };
  }
  return best;
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

function experienceDecision(text: string): { reject: string; note: string } {
  let required = 0;
  let saw = false;
  let flexible = false;
  for (const sentence of text.split(/[.\n]/)) {
    const years = sentence.match(/(\d+)\s*(?:\+|to|-|–)?\s*(?:\d+)?\s*\+?\s*years/i);
    if (years?.[1] === undefined) continue;
    const value = Number(years[1]);
    const soft = /preferred|or equivalent|nice to have|ideally/i.test(sentence);
    if (soft) {
      flexible = true;
      continue;
    }
    saw = true;
    if (value > required) required = value;
  }
  if (!saw && flexible) return { reject: "", note: "4+ years appears only as preferred or equivalent experience." };
  if (!saw) return { reject: "", note: "No numeric experience minimum is stated." };
  if (required <= 3) return { reject: "", note: `Required experience is about ${required} years.` };
  if (flexible && closeMatch(text) && !specializedAmlOwnership(text)) {
    return { reject: "", note: `${required}+ years is a screening risk, and the posting also allows equivalent experience that matches verified review work.` };
  }
  return { reject: `${required}+ years of specialized experience is a hard requirement.`, note: `${required}+ years required.` };
}

function closeMatch(text: string): boolean {
  const hits = [/fraud|escalat/, /discrepanc|claim|adjudicat/, /identity|verif/, /document/].filter((pattern) => pattern.test(text));
  return hits.length >= 2;
}

function specializedAmlOwnership(text: string): boolean {
  return /sar (?:filing|narrative)|must have[^.]{0,40}sar|kyc (?:case )?ownership|aml alert ownership|siu case ownership/i.test(text);
}

function educationDecision(text: string): { reject: string; note: string; flag: string } {
  const bachelorRequired = /bachelor(?:'s|’s)?(?: degree)?.{0,40}required|required[^.]{0,40}bachelor/i.test(text);
  const bachelorPreferred = /bachelor(?:'s|’s)?(?: degree)?.{0,40}preferred|preferred[^.]{0,30}bachelor/i.test(text);
  const otherCredential = /(?:cfe|cams|bar admission|rn license|cpa)\s+(?:is )?required|required[^.]{0,20}(?:cfe|cams)/i.test(text);
  if (bachelorRequired) return { reject: "A bachelor's degree is required.", note: "Bachelor's degree required.", flag: "" };
  if (otherCredential) return { reject: "A credential the candidate does not have is required.", note: "Required credential is not on the verified profile.", flag: "" };
  if (bachelorPreferred) {
    return { reject: "", note: "Associate degree in Criminal Justice. Bachelor's is preferred, not required.", flag: "A bachelor's degree is listed as preferred." };
  }
  return { reject: "", note: "No mandatory bachelor's degree is stated. Verified education is an associate degree in Criminal Justice.", flag: "" };
}

export function payDecision(opening: Opening, pathway: Pathway, rules: AmlRules = amlRules): { ok: boolean; reason: string; range: string; flag: string } {
  const exception = rules.exceptions.find((item) => isException(opening, item));
  const parsed = parsePay(`${opening.salaryText}\n${opening.description}`, rules.pay.fullTimeHours);
  if (exception !== undefined) {
    const min = exception.hourlyMin * rules.pay.fullTimeHours;
    const max = exception.hourlyMax * rules.pay.fullTimeHours;
    const posted = parsed.range || `$${exception.hourlyMin.toFixed(2)}–$${exception.hourlyMax.toFixed(2)}/hour`;
    return {
      ok: true,
      reason: "",
      range: `${posted}. Annualized $${Math.round(min).toLocaleString("en-US")}–$${Math.round(max).toLocaleString("en-US")} on the preserved Figure Lending exception.`,
      flag: "Preserved Figure Lending exception for requisition 8873056002. The $60,000 floor is waived for this requisition only.",
    };
  }
  if (parsed.min === null) {
    const floor = pathway === "bridge" ? rules.pay.bridgeFloor : rules.pay.standardFloor;
    return {
      ok: true,
      reason: "",
      range: "Base pay is not posted.",
      flag: `Base pay is not posted. Confirm at least $${floor.toLocaleString("en-US")} before acceptance.`,
    };
  }
  const floor = pathway === "bridge" ? rules.pay.bridgeFloor : rules.pay.standardFloor;
  const stretch = pathway === "bridge" ? rules.pay.bridgeStretchMax : rules.pay.standardStretchMax;
  const max = parsed.max ?? parsed.min;
  const range = `${parsed.range}${parsed.assumption === "" ? "" : ` (${parsed.assumption})`}`;
  if (parsed.min >= floor) return { ok: true, reason: "", range, flag: "" };
  if (max >= stretch && plausibleOffer(opening, pathway)) {
    return {
      ok: true,
      reason: "",
      range,
      flag: `The posted minimum is below $${floor.toLocaleString("en-US")}. The maximum still clears $${stretch.toLocaleString("en-US")}. The minimum must be confirmed before acceptance.`,
    };
  }
  return { ok: false, reason: `Base pay does not clear the $${floor.toLocaleString("en-US")} floor.`, range, flag: "" };
}

function isException(opening: Opening, item: AmlRules["exceptions"][number]): boolean {
  return (
    normalize(opening.employer).includes(normalize(item.employer)) &&
    normalize(opening.title).includes(normalize(item.title)) &&
    opening.requisitionId === item.requisitionId
  );
}

function plausibleOffer(opening: Opening, pathway: Pathway): boolean {
  if (pathway === "bridge") return casework(`${opening.title} ${opening.description}`);
  return closeMatch(`${opening.title} ${opening.description}`);
}

function parsePay(text: string, fullTimeHours: number): { min: number | null; max: number | null; range: string; assumption: string } {
  const cleaned = text.replace(/\$[\d,.]+[^.\n]{0,24}(?:bonus|equity|commission|overtime|\bote\b)/gi, "");
  const hourly = cleaned.match(/\$(\d+(?:\.\d{1,2})?)\s*(?:-|–|to)\s*\$?(\d+(?:\.\d{1,2})?)\s*(?:\/|per\s+)hour/i);
  if (hourly?.[1] !== undefined && hourly[2] !== undefined) {
    const stated = cleaned.match(/(\d+)\s*hours?\s*(?:a|per)\s*week/i);
    const weekly = stated?.[1] !== undefined ? Number(stated[1]) : null;
    const hours = weekly !== null ? weekly * 52 : fullTimeHours;
    const assumption = weekly === null ? `${fullTimeHours.toLocaleString("en-US")}-hour assumption` : `${weekly} hours/week × 52`;
    const min = Math.round(Number(hourly[1]) * hours);
    const max = Math.round(Number(hourly[2]) * hours);
    return { min, max, range: `$${hourly[1]}–$${hourly[2]}/hour, about $${min.toLocaleString("en-US")}–$${max.toLocaleString("en-US")}/year`, assumption };
  }
  const annual = cleaned.match(/\$(\d{2,3}(?:,\d{3})+|\d{4,6})\s*(?:-|–|to)\s*\$?(\d{2,3}(?:,\d{3})+|\d{4,6})/);
  if (annual?.[1] !== undefined && annual[2] !== undefined) {
    const min = Number(annual[1].replace(/,/g, ""));
    const max = Number(annual[2].replace(/,/g, ""));
    return { min, max, range: `$${min.toLocaleString("en-US")}–$${max.toLocaleString("en-US")}`, assumption: "" };
  }
  return { min: null, max: null, range: "", assumption: "" };
}

function casework(text: string): boolean {
  return /review|investigat|research/i.test(text) && /discrepanc|inconsistenc|mismatch/i.test(text) && /document/i.test(text) && /escalat|recommend|adjudicat|decision/i.test(text);
}

function routineOps(title: string, text: string): boolean {
  return /\b(call center|customer service|sales|data entry|router|routing)\b/i.test(`${title} ${text.slice(0, 300)}`);
}

export function tenureLabel(item: EvidenceItem, now: Date): string {
  if (item.start === "") return item.label;
  const end = item.end ?? now.toISOString();
  const months = monthsBetween(item.start, end);
  if (months === null) return item.label;
  const span = item.end === null ? "current" : "ended";
  return `${item.label}, ${months} months calculated from the dates (${span})`;
}
