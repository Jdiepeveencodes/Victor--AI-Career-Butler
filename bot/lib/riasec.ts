/** Holland letters in hexagon order. */
export const HOLLAND_LETTERS = ["R", "I", "A", "S", "E", "C"] as const;

export type HollandLetter = (typeof HOLLAND_LETTERS)[number];

export type QuizConstruct =
  | HollandLetter
  | "strengths"
  | "energy"
  | "drain"
  | "values"
  | "environment"
  | "extraversion"
  | "conscientiousness"
  | "openness"
  | "agreeableness"
  | "stability"
  | "income"
  | "nonnegotiable"
  | "experience";

/** Diagnostic interview. Ask these one at a time, in this order. Wording must match instructions.md. */
export const QUESTIONS: readonly { construct: QuizConstruct; prompt: string }[] = [
  {
    construct: "strengths",
    prompt:
      "What do people already rely on you for, even when it is not your job title? Tell me about one result you produced that did not depend on the title.",
  },
  {
    construct: "R",
    prompt:
      "When a machine, vehicle, or piece of equipment breaks, do you want to be the person who fixes it, or do you want that work to go to someone else?",
  },
  {
    construct: "energy",
    prompt: "Describe a task that makes you lose track of time. What are you actually doing during it?",
  },
  {
    construct: "I",
    prompt: "How do you feel about being the person who digs into why a system, a dataset, or an experiment went wrong?",
  },
  {
    construct: "values",
    prompt:
      "For the work you want next, which one matters most: mastery, helping people, creative freedom, status, security, or money? Say why the others lose.",
  },
  {
    construct: "A",
    prompt: "Do you want your days spent designing, writing, or making something original, or would that kind of work drain you?",
  },
  {
    construct: "drain",
    prompt: "Name a kind of task that drains you even when you are good at it.",
  },
  {
    construct: "S",
    prompt: "Do you want to spend the day teaching, coaching, or taking care of other people?",
  },
  {
    construct: "environment",
    prompt:
      "What do the room, the schedule, and the people around you need to be like for you to do good work? Include remote, hybrid, onsite, or flexible, and the city or region you can work from.",
  },
  {
    construct: "E",
    prompt: "Do you want to lead, sell, or persuade people toward a decision, or does that kind of influence wear you out?",
  },
  {
    construct: "extraversion",
    prompt: "Do you do your best work around other people, or after long stretches alone?",
  },
  {
    construct: "C",
    prompt: "How do you feel about being responsible for records, schedules, and procedures staying accurate?",
  },
  {
    construct: "conscientiousness",
    prompt: "When a plan falls apart, do you rebuild the checklist or change the plan?",
  },
  {
    construct: "income",
    prompt: "What is the lowest yearly pay you can accept for the next role, and what would make that number move?",
  },
  {
    construct: "openness",
    prompt: "Are you pulled toward new, ambiguous problems, or toward a craft you already know how to do well?",
  },
  {
    construct: "nonnegotiable",
    prompt:
      "What will you refuse even for the right title? Travel, nights, a hovering manager, a particular industry, a new degree, or something else?",
  },
  {
    construct: "agreeableness",
    prompt: "When a teammate is wrong, do you push the point or keep the peace?",
  },
  {
    construct: "experience",
    prompt: "How many years have you been doing paid work, and what headline would you put on yourself today?",
  },
  {
    construct: "stability",
    prompt: "How do you handle a week of criticism, shifting priorities, or public pressure?",
  },
  {
    construct: "R",
    prompt: "Would you rather spend a day operating tools or equipment on a site, or stay away from that work?",
  },
  {
    construct: "I",
    prompt: "Do you want time to study how something works before you act, or do you want to skip the research and move?",
  },
  {
    construct: "A",
    prompt: "If nobody asked you to, would you still write, design, or make things?",
  },
  {
    construct: "S",
    prompt: "When people are in a conflict or a hard change, do you want to be in that conversation?",
  },
  {
    construct: "E",
    prompt: "Do you want to negotiate deals or own the outcome of a venture, or do you want that pressure on someone else?",
  },
  {
    construct: "C",
    prompt: "When the details have to be right, do you want to be the person who checks the work and keeps the process in order?",
  },
];

export const RIASEC_QUESTIONS = QUESTIONS.filter((question) =>
  (HOLLAND_LETTERS as readonly string[]).includes(question.construct),
);

export const FAMILIES: Record<HollandLetter, string> = {
  R: "Skilled trades, technicians, transportation, construction, and hands-on operations.",
  I: "Research, software, data, engineering analysis, and laboratory science.",
  A: "Design, writing, media, architecture, and other original creative work.",
  S: "Teaching, counseling, health support, human resources, and community services.",
  E: "Sales, management, entrepreneurship, marketing, and client development.",
  C: "Accounting, finance operations, administration, compliance, and process control.",
};

const PHRASES: { letter: HollandLetter; phrase: string }[] = [
  { letter: "I", phrase: "software" },
  { letter: "I", phrase: "developer" },
  { letter: "I", phrase: "data" },
  { letter: "I", phrase: "research" },
  { letter: "I", phrase: "scientist" },
  { letter: "A", phrase: "designer" },
  { letter: "A", phrase: "design" },
  { letter: "A", phrase: "writer" },
  { letter: "A", phrase: "content" },
  { letter: "A", phrase: "brand" },
  { letter: "E", phrase: "account executive" },
  { letter: "E", phrase: "sales" },
  { letter: "E", phrase: "marketing" },
  { letter: "E", phrase: "business development" },
  { letter: "E", phrase: "founder" },
  { letter: "S", phrase: "customer success" },
  { letter: "S", phrase: "recruiter" },
  { letter: "S", phrase: "teacher" },
  { letter: "S", phrase: "nurse" },
  { letter: "S", phrase: "counsel" },
  { letter: "C", phrase: "accountant" },
  { letter: "C", phrase: "bookkeep" },
  { letter: "C", phrase: "compliance" },
  { letter: "C", phrase: "payroll" },
  { letter: "C", phrase: "administrator" },
  { letter: "R", phrase: "technician" },
  { letter: "R", phrase: "mechanic" },
  { letter: "R", phrase: "electrician" },
  { letter: "R", phrase: "construction" },
  { letter: "R", phrase: "warehouse" },
  { letter: "I", phrase: "engineer" },
  { letter: "I", phrase: "analyst" },
  { letter: "E", phrase: "manager" },
  { letter: "S", phrase: "support" },
  { letter: "C", phrase: "operations" },
  { letter: "C", phrase: "coordinator" },
];

export type InterestScore = {
  scores: Record<HollandLetter, number>;
  code: string;
  letters: HollandLetter[];
  families: { letter: HollandLetter; summary: string }[];
};

export function scoreInterests(ratings: number[]): InterestScore {
  const totals = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  const counts = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  for (let index = 0; index < RIASEC_QUESTIONS.length; index += 1) {
    const question = RIASEC_QUESTIONS[index];
    if (question === undefined) continue;
    const letter = question.construct as HollandLetter;
    totals[letter] += ratings[index] ?? 0;
    counts[letter] += 1;
  }
  const scores = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  for (const letter of HOLLAND_LETTERS) {
    const count = counts[letter];
    scores[letter] = count === 0 ? 0 : Math.round((totals[letter] / count) * 100) / 100;
  }
  const letters = HOLLAND_LETTERS.map((letter) => ({ letter, score: scores[letter] }))
    .sort(
      (left, right) =>
        right.score - left.score ||
        HOLLAND_LETTERS.indexOf(left.letter) - HOLLAND_LETTERS.indexOf(right.letter),
    )
    .slice(0, 3)
    .map((entry) => entry.letter);
  return {
    scores,
    code: letters.join(""),
    letters,
    families: letters.map((letter) => ({ letter, summary: FAMILIES[letter] })),
  };
}

/** Hexagon distance: same = 1, adjacent = 0.67, one step further = 0.33, opposite = 0. */
export function congruence(left: HollandLetter, right: HollandLetter): number {
  const distance = Math.abs(HOLLAND_LETTERS.indexOf(left) - HOLLAND_LETTERS.indexOf(right));
  const steps = Math.min(distance, HOLLAND_LETTERS.length - distance);
  if (steps === 0) return 1;
  if (steps === 1) return 0.67;
  if (steps === 2) return 0.33;
  return 0;
}

export function interestFit(code: HollandLetter[], text: string): number {
  const haystack = text.toLowerCase();
  const match = PHRASES.find((entry) => haystack.includes(entry.phrase));
  if (match === undefined) return 0.5;
  const considered = code.slice(0, 2);
  if (considered.length === 0) return 0.5;
  return Math.max(...considered.map((letter) => congruence(letter, match.letter)));
}
