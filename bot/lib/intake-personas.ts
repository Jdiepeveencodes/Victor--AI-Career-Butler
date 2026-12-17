/**
 * Fixed intake interviews for regression.
 * Ten people, the real 25 questions, and the 12 Holland ratings in question order.
 * Re-run `npm test` and compare bot/lib/intake-personas.golden.txt across periods.
 */
import { QUESTIONS, scoreInterests, type HollandLetter, type InterestScore } from "./riasec.js";

export type WorkMode = "remote" | "hybrid" | "onsite" | "flexible";

export type IntakePersona = {
  id: string;
  name: string;
  age: number;
  industry: string;
  situation: string;
  paidWorkHistory: boolean;
  answers: string[];
  /** Ratings for Holland questions, in interview order: 2, 4, 6, 8, 10, 12, 20, 21, 22, 23, 24, 25. */
  ratings: number[];
  headline: string;
  location: string;
  workMode: WorkMode;
  yearsExperience: number;
  incomeFloor: string;
  nonnegotiables: string;
};

function answers(lines: readonly string[]): string[] {
  if (lines.length !== QUESTIONS.length) {
    throw new Error(`expected ${QUESTIONS.length} answers, got ${lines.length}`);
  }
  if (lines.some((line) => line.trim().length === 0)) {
    throw new Error("an intake answer is empty");
  }
  return [...lines];
}

function ratings(
  realistic: number,
  investigative: number,
  artistic: number,
  social: number,
  enterprising: number,
  conventional: number,
  realisticAgain: number,
  investigativeAgain: number,
  artisticAgain: number,
  socialAgain: number,
  enterprisingAgain: number,
  conventionalAgain: number,
): number[] {
  const values = [
    realistic,
    investigative,
    artistic,
    social,
    enterprising,
    conventional,
    realisticAgain,
    investigativeAgain,
    artisticAgain,
    socialAgain,
    enterprisingAgain,
    conventionalAgain,
  ];
  if (values.some((value) => !Number.isInteger(value) || value < 1 || value > 5)) {
    throw new Error(`ratings must be integers from 1 to 5: ${values.join(",")}`);
  }
  return values;
}

export const INTAKE_PERSONAS: readonly IntakePersona[] = [
  {
    id: "maya-chen",
    name: "Maya Chen",
    age: 18,
    industry: "Customer service",
    situation: "Graduated high school this spring. No paid work history. Wants a first onsite job at a counter or clinic desk.",
    paidWorkHistory: false,
    headline: "High school graduate seeking a first customer-service job",
    location: "Sequim, Washington",
    workMode: "onsite",
    yearsExperience: 0,
    incomeFloor: "$33,000",
    nonnegotiables: "No overnight shifts, no bachelor's degree requirement, no unpaid travel.",
    ratings: ratings(2, 3, 2, 5, 2, 5, 2, 2, 1, 4, 2, 5),
    answers: answers([
      "Friends ask me to keep the group on time and to explain homework. I organized a fundraiser table that raised $640 without a job title.",
      "I want a broken machine or vehicle to go to someone else, unless it is a simple fix at home.",
      "I lose track of time arranging a shift board and greeting people so nobody is left waiting.",
      "I will look at a wrong result, and I do not want a whole day inside a broken dataset.",
      "Helping people matters most. Security is close. Mastery can wait, and status and money are not why I want a first job.",
      "Spending the day designing, writing, or making something original would drain me.",
      "Cold calls drain me even when I can read a script.",
      "I want the day helping people through a counter, a clinic desk, or a classroom-aide role.",
      "A predictable daytime schedule, a calm room, and a manager I can see. Onsite in Sequim, Washington.",
      "Persuading people toward a big decision wears me out. I can explain a process.",
      "I do my best work around other people in short bursts, not alone all day.",
      "I want the records and the schedule to be right. That is the part people already trust me with.",
      "When a plan falls apart I rebuild the checklist first.",
      "The lowest pay I can accept is about $33,000 a year, roughly $16 an hour. It moves up for a bus pass or health coverage.",
      "I want a craft I can learn and then do well, not a brand-new problem every hour.",
      "I will refuse overnight shifts, a job that requires a bachelor's degree, and unpaid travel.",
      "I keep the peace unless someone could get hurt.",
      "I have zero years of paid work. My headline is a high school graduate looking for a first customer-service job.",
      "I write the criticism down, ask one question, and do not argue in public.",
      "I would stay away from a day of tools or equipment on a site.",
      "I want a short explanation, then I want to move. I do not want a research project.",
      "I would not spend a free day designing or writing.",
      "I will sit in a hard conversation if someone needs a calm person there.",
      "I want the pressure of a deal or a venture on someone else.",
      "Yes. I want to be the person who checks the list and keeps the process in order.",
    ]),
  },
  {
    id: "andre-williams",
    name: "Andre Williams",
    age: 38,
    industry: "Office administration",
    situation: "Stay-at-home parent for twelve years, now transitioning into paid office work. No employer history. School-hour schedule.",
    paidWorkHistory: false,
    headline: "Stay-at-home parent moving into office administration",
    location: "Port Angeles, Washington",
    workMode: "hybrid",
    yearsExperience: 0,
    incomeFloor: "$42,000",
    nonnegotiables: "No nights, no weekends, no overnight travel, no four-year degree as a condition of the job.",
    ratings: ratings(1, 3, 2, 3, 2, 5, 1, 4, 1, 3, 1, 5),
    answers: answers([
      "The school and the pediatric office rely on me to keep forms, appointments, and snack lists straight. I rebuilt our family's medical folder so a new sitter could follow it.",
      "Send a broken machine to someone who wants that work.",
      "I lose track of time sorting paperwork into a system other people can use.",
      "I like finding which step was skipped. I do not want to debug software.",
      "Security matters most. Helping people is close. Status and creative freedom lose because the household needs a stable schedule and pay.",
      "A day of original design would drain me.",
      "Selling, even when I can do it at a school fair, drains me.",
      "I have taken care of people for years. I want some of that in the job, and not a full day of other people's emotions.",
      "Daytime hours that match a school calendar, a quiet desk, and hybrid work with two days at home in Port Angeles, Washington.",
      "Leading a pitch wears me out.",
      "I need a stretch alone to finish the records, then a short check-in with people.",
      "Accurate records and procedures are the work I want.",
      "When a plan falls apart I rebuild the checklist.",
      "The lowest yearly pay I can accept is $42,000. It moves up if the job is onsite five days or has no health coverage.",
      "I am pulled toward a craft I can learn well: office coordination.",
      "I will refuse nights, weekends, overnight travel, and a new four-year degree as a condition of the job.",
      "I keep the peace and write the correction down.",
      "I have zero years of paid work. My headline is a stay-at-home parent moving into office administration.",
      "I stick to the written priority list and ask which item actually moved.",
      "I would stay away from site equipment.",
      "I want to know the procedure before I act.",
      "I would not write, design, or make things on my own time.",
      "I can be in a hard conversation, and I do not want that to be the whole job.",
      "I want deal and venture pressure on someone else.",
      "Yes. Checking the work is what I am good at.",
    ]),
  },
  {
    id: "priya-shah",
    name: "Priya Shah",
    age: 24,
    industry: "Software",
    situation: "Finished a coding bootcamp. Projects and classmates only. No paid work history. Wants a junior software role.",
    paidWorkHistory: false,
    headline: "Bootcamp graduate seeking a junior software role",
    location: "Portland, Oregon",
    workMode: "remote",
    yearsExperience: 0,
    incomeFloor: "$55,000",
    nonnegotiables: "No existing computer-science degree requirement, no weekly night on-call, no unpaid overtime as the norm.",
    ratings: ratings(2, 5, 3, 2, 2, 4, 2, 5, 4, 2, 2, 4),
    answers: answers([
      "Classmates rely on me to trace a bug. I found why a group project kept failing a test by reading the log, without a job title.",
      "I will fix a computer. I do not want vehicle or heavy-equipment work.",
      "I lose track of time reading an error and changing one thing until the test passes.",
      "Digging into why a system went wrong is the work I want.",
      "Mastery matters most. Money can come later. Status and creative freedom lose to getting the system right.",
      "I want to make software. A day of visual design would be mixed, not the core of the job.",
      "Unstructured networking events drain me.",
      "I can explain a bug to a classmate. I do not want a day of caregiving.",
      "A quiet remote day, headphones on, with home base in Portland, Oregon. A standup is enough people.",
      "Persuading a buyer wears me out.",
      "I do my best work in long stretches alone, then a short review.",
      "I want the steps written down so the next person can repeat the fix.",
      "I change the plan when the checklist is about the wrong problem, and then I write the new checklist.",
      "The lowest yearly pay I can accept is $55,000. It moves up for a city with higher rent.",
      "I am pulled toward new, ambiguous problems.",
      "I will refuse a role that requires an existing computer-science degree, night on-call every week, or unpaid overtime as the norm.",
      "I push the point on the technical fact, then I stop.",
      "I have zero years of paid work. My headline is a bootcamp graduate seeking a junior software role.",
      "I separate the comment from the person, rewrite the task, and sleep before I answer a public thread.",
      "I would stay away from a construction site. A keyboard is the tool I want.",
      "I want time to study how something works before I change it.",
      "Yes. I would still build small tools if nobody asked.",
      "I do not want to be the person in the conflict.",
      "I want commercial pressure on someone else.",
      "Yes, for the tests and the release checklist.",
    ]),
  },
  {
    id: "luis-ortega",
    name: "Luis Ortega",
    age: 26,
    industry: "Software",
    situation: "Junior software engineer with three years of paid product work. Wants to stay technical.",
    paidWorkHistory: true,
    headline: "Software engineer who makes deploys boring",
    location: "Seattle, Washington",
    workMode: "hybrid",
    yearsExperience: 3,
    incomeFloor: "$120,000",
    nonnegotiables: "No hovering manager, no weekly unpaid weekend deploys, no role that is mostly sales.",
    ratings: ratings(2, 5, 3, 2, 2, 4, 2, 5, 4, 2, 2, 5),
    answers: answers([
      "The team relies on me to untangle a flaky deploy. Last quarter I cut a 40-minute build to 12 minutes.",
      "I will open a workstation. Send a vehicle to a technician.",
      "I lose track of time tracing a production error with the logs open.",
      "I want that investigation. Finding why a system went wrong is the good part of the job.",
      "Mastery matters most. Helping people and money are real, and they lose to getting better at the craft.",
      "I like making the product. A day of pure visual design is not my day.",
      "Writing status slides for executives drains me even though I can do it.",
      "I will mentor a new hire for an hour. I do not want a teaching day.",
      "Hybrid in Seattle, two days in a quiet office, and no open-floor shouting.",
      "I can explain a technical decision. Selling wears me out.",
      "I do the hard work alone and use people for review.",
      "I want the runbook accurate.",
      "I change the plan and then write the new checklist.",
      "The lowest yearly pay I can accept is $120,000. It moves up for on-call every week.",
      "I want ambiguous problems inside a craft I already know.",
      "I will refuse a hovering manager, weekly unpaid weekend deploys, and a role that is mostly sales.",
      "I push the technical point.",
      "I have three years of paid software work. My headline is a software engineer who makes deploys boring.",
      "I log the criticism, ship a smaller slice, and do not perform certainty I do not have.",
      "I would stay off a job site.",
      "I want to study how it works before I act.",
      "Yes. I would still build small tools and notes if nobody asked.",
      "I will join a conflict only when it is about the work.",
      "I do not want to own the outcome of a venture.",
      "Yes. I want the checklist that keeps a release honest.",
    ]),
  },
  {
    id: "helen-okonkwo",
    name: "Helen Okonkwo",
    age: 41,
    industry: "Healthcare",
    situation: "Bedside registered nurse with fourteen years of paid hospital work.",
    paidWorkHistory: true,
    headline: "Bedside nurse who steadies a unit",
    location: "Tacoma, Washington",
    workMode: "onsite",
    yearsExperience: 14,
    incomeFloor: "$85,000",
    nonnegotiables: "No for-profit hospice quota, no nights-only schedule, no hidden staffing ratios.",
    ratings: ratings(3, 4, 1, 5, 3, 5, 2, 3, 1, 5, 2, 5),
    answers: answers([
      "The floor relies on me when a patient is scared and the chart is behind. I caught a medication mismatch before the dose left the room.",
      "I will check a pump or a bed. I do not want to rebuild an engine.",
      "I lose track of time teaching a new nurse a calm admission and watching the numbers until they make sense.",
      "I want to know why a result does not match the patient. A dataset for its own sake is not my day.",
      "Helping people matters most. Security is close. Status and creative freedom lose.",
      "A day spent designing or making something original would drain me.",
      "Fighting an insurance portal for an hour while a patient is waiting drains me.",
      "Yes. Teaching, coaching, and care are the job I want.",
      "Onsite at a hospital in Tacoma, 12-hour days on a posted schedule, and a team that answers when I call.",
      "I will advocate for a patient. A sales pitch wears me out.",
      "I do my best work around other people.",
      "The record has to be right. That is patient safety.",
      "I rebuild the checklist unless the patient changed the plan.",
      "The lowest yearly pay I can accept is $85,000. It moves up for mandatory extra weekends.",
      "I want a craft I know, with new patients inside it.",
      "I will refuse a for-profit hospice quota, a nights-only schedule with no rotation choice, and a job that hides staffing ratios.",
      "I push the point when the care is wrong. I keep the peace on tone.",
      "I have fourteen years of paid nursing. My headline is a bedside nurse who steadies a unit.",
      "I debrief with one person, then go back to the list. A public pile-on waits until the patient is safe.",
      "I will use clinical equipment. I do not want a construction site.",
      "I want enough study to be safe, then I act.",
      "I would not write or design on my own time for the job.",
      "Yes. I want to be in the conversation when people are in a hard change.",
      "I want venture pressure on someone else.",
      "Yes. I want to check the medication and keep the process in order.",
    ]),
  },
  {
    id: "darren-holt",
    name: "Darren Holt",
    age: 34,
    industry: "Skilled trades",
    situation: "Licensed electrician with eleven years of paid field work in Clallam County.",
    paidWorkHistory: true,
    headline: "Licensed electrician who leaves a panel someone else can service",
    location: "Clallam County, Washington",
    workMode: "onsite",
    yearsExperience: 11,
    incomeFloor: "$78,000",
    nonnegotiables: "No unpaid travel, no residential on-call every night, no contractor that skips permits.",
    ratings: ratings(5, 3, 2, 3, 2, 5, 5, 3, 1, 2, 2, 4),
    answers: answers([
      "Neighbors call me when a breaker trips. I traced a garage fault that two other people had mislabeled.",
      "I want to be the person who fixes the machine, the vehicle, or the equipment.",
      "I lose track of time pulling a clean run and testing it until the meter reads right.",
      "I want the cause when it is in the building. A lab experiment is not my day.",
      "Mastery of the trade matters most. Money follows the license. Status loses.",
      "Original design drains me. I follow the drawing and make it real.",
      "Sitting in a sales meeting drains me.",
      "I will show an apprentice the safe way. I do not want a day of counseling.",
      "Onsite in Clallam County, Washington, early starts, a crew that leaves the site clean, and no open office.",
      "I will tell a customer what the code requires. Persuading them to buy more wears me out.",
      "I do my best work with a small crew, not a crowd, and not fully alone.",
      "The permit and the panel schedule have to match the work.",
      "I rebuild the checklist. The code did not change because the plan did.",
      "The lowest yearly pay I can accept is $78,000. It moves up for a long commute out of the county or a job with no apprenticeship time.",
      "I am pulled toward a craft I already know how to do well.",
      "I will refuse unpaid travel, residential on-call every night, and a contractor that skips permits.",
      "I push the point on safety.",
      "I have eleven years of paid electrical work. My headline is a licensed electrician who leaves a panel someone else can service.",
      "I fix what the criticism named and ignore the volume.",
      "I would rather spend the day operating tools on a site.",
      "I study the drawing, then I work. I do not want a research career.",
      "I might sketch a layout. I would not write or design for its own sake.",
      "I will settle a site argument about the work. I do not want family-conflict work.",
      "I do not want to own the bid pressure.",
      "Yes. The inspection fails if the details are wrong.",
    ]),
  },
  {
    id: "naomi-brooks",
    name: "Naomi Brooks",
    age: 32,
    industry: "Accounting",
    situation: "Staff accountant with eight years of paid close-the-books work.",
    paidWorkHistory: true,
    headline: "Accountant who makes the close predictable",
    location: "Olympia, Washington",
    workMode: "hybrid",
    yearsExperience: 8,
    incomeFloor: "$70,000",
    nonnegotiables: "No hidden adjusting entries, no nights, no sales quota.",
    ratings: ratings(1, 4, 1, 2, 2, 5, 1, 4, 1, 2, 1, 5),
    answers: answers([
      "The controller relies on me to find why a balance does not tie. I closed a month that had been late for a year.",
      "Send broken equipment to someone else.",
      "I lose track of time reconciling an account until the difference is explained.",
      "Yes, when the system is the ledger. I want the reason the number moved.",
      "Security matters most, with mastery beside it. Status and creative freedom lose.",
      "A day of original design would drain me.",
      "Entertaining clients drains me even when I am good at the conversation.",
      "I will train a clerk. Caregiving is not the job.",
      "Hybrid in Olympia, a quiet close on a known calendar, and people who answer with the source document.",
      "Persuasion wears me out.",
      "I do the close alone and use people for the questions.",
      "Records and procedures staying accurate is the job I want.",
      "When a plan falls apart I rebuild the checklist.",
      "The lowest yearly pay I can accept is $70,000. It moves up if the close includes every weekend.",
      "I want a craft I know, with a new account inside it now and then.",
      "I will refuse a firm that wants me to hide an adjusting entry, nights, and a sales quota.",
      "I push the point on the number and keep the rest of the peace.",
      "I have eight years of paid accounting. My headline is an accountant who makes the close predictable.",
      "I document the criticism, correct the entry, and do not debate it in a hallway.",
      "I would stay away from a day on a site.",
      "I study the support before I post the entry.",
      "I would not write, design, or make things if nobody asked.",
      "I do not want the conflict conversation unless it is about the books.",
      "I want deal pressure on someone else.",
      "Yes. I want to be the person who checks the work and keeps the process in order.",
    ]),
  },
  {
    id: "marco-diaz",
    name: "Marco Diaz",
    age: 29,
    industry: "Hospitality",
    situation: "Line cook moving toward sous chef, with six years of paid kitchen work.",
    paidWorkHistory: true,
    headline: "Cook who keeps a Saturday service fed",
    location: "Portland, Oregon",
    workMode: "onsite",
    yearsExperience: 6,
    incomeFloor: "$52,000",
    nonnegotiables: "No chain that bans changing the special, no unpaid travel, no owner hovering on the line.",
    ratings: ratings(4, 3, 5, 3, 3, 4, 4, 2, 5, 2, 2, 3),
    answers: answers([
      "The line relies on me when a ticket stack hits. I rewrote the prep list so Saturday no longer runs out of sauce.",
      "I will fix the oven and the knife station. Send the car to a mechanic.",
      "I lose track of time building a plate and tasting it until the salt is right.",
      "I want to know why a recipe failed. A dataset is not my problem.",
      "Mastery of the food matters most. Creative freedom is part of that. Status loses.",
      "I want the day spent making something original.",
      "Inventory spreadsheets drain me even though I can do them.",
      "I coach the line. I do not want a caregiving day.",
      "Onsite in a Portland kitchen, nights I chose, a loud line, and a quiet office for the order. Not remote.",
      "I will push the team toward a menu decision. Selling to guests all day wears me out.",
      "I do my best work around the brigade.",
      "The prep list and the temperatures have to be accurate. I do not want to live in the binder.",
      "I change the plan when the delivery is wrong, then I write the new list.",
      "The lowest yearly pay I can accept is $52,000. It moves up for a kitchen with no health coverage.",
      "I want a craft I know, with a new dish inside it.",
      "I will refuse a chain that bans changing the special, unpaid travel, and a hovering owner on the line.",
      "I push the point during service and talk it through after.",
      "I have six years of paid kitchen work. My headline is a cook who keeps a Saturday service fed.",
      "I take the note after the rush, not during the ticket.",
      "I want the day on kitchen tools, not a construction site.",
      "I taste and move. Long research is for the one new dish, not every plate.",
      "Yes. I would still cook and plate if nobody asked.",
      "I will handle a line conflict. I do not want to be a counselor.",
      "I do not want to own the restaurant's debt.",
      "Yes for the temperatures and the labels. I do not want to be only the auditor.",
    ]),
  },
  {
    id: "grace-nguyen",
    name: "Grace Nguyen",
    age: 44,
    industry: "Education",
    situation: "High school science teacher with seventeen years of paid classroom work.",
    paidWorkHistory: true,
    headline: "High school science teacher who makes labs finishable",
    location: "Port Angeles, Washington",
    workMode: "onsite",
    yearsExperience: 17,
    incomeFloor: "$68,000",
    nonnegotiables: "No scripted curriculum she cannot adapt, no night sports duty every week, no hidden class size.",
    ratings: ratings(3, 4, 4, 5, 2, 4, 2, 4, 3, 5, 1, 4),
    answers: answers([
      "Students and parents rely on me to make a hard idea plain. A class that had been failing the lab finished the year with every student turning in a complete notebook.",
      "I will set up a lab station. Send the vehicle to someone else.",
      "I lose track of time building a lab so a student discovers the result instead of copying it.",
      "I want to know why an experiment failed, with the student next to me.",
      "Helping people matters most. Mastery of the subject serves that. Status and money lose.",
      "I design lessons. A day of commercial art would drain me.",
      "Grading the same worksheet for the fourth time, when I already know who understands it, drains me.",
      "Yes. Teaching is the day I want.",
      "Onsite at a high school in Port Angeles, a classroom with a door, a bell schedule, and colleagues who share materials.",
      "I will persuade a student to try again. Selling a product wears me out.",
      "I do my best work around students, then I need an hour alone to plan.",
      "The gradebook and the lab safety log have to be right.",
      "I change the plan for the class in front of me, then I update the checklist.",
      "The lowest yearly pay I can accept is $68,000, the local scale. It moves up only for a longer commute or a lost prep period.",
      "I want a craft I know, with a new lab question inside it.",
      "I will refuse a scripted curriculum I cannot adapt, night sports duty every week, and a district that hides class size.",
      "I push the point on the science and keep the relationship.",
      "I have seventeen years of paid teaching. My headline is a high school science teacher who makes labs finishable.",
      "I read the complaint after school, change one part of the lesson, and do not answer in anger.",
      "A lab is enough equipment. I do not want a construction day.",
      "I study the demonstration before class, then the students move.",
      "Yes. I would still build small demos if nobody asked.",
      "Yes. A hard change in a student's life belongs in the conversation.",
      "I want venture pressure away from me.",
      "Yes, for safety and the grade record.",
    ]),
  },
  {
    id: "ruth-callahan",
    name: "Ruth Callahan",
    age: 51,
    industry: "Agricultural equipment sales",
    situation: "Sales lead with twenty-two years of paid equipment sales to farms.",
    paidWorkHistory: true,
    headline: "Sales lead who fits a machine to a farm",
    location: "Yakima, Washington",
    workMode: "hybrid",
    yearsExperience: 22,
    incomeFloor: "$90,000",
    nonnegotiables: "No warehouse nights, no product she would not put on her own place, no manager rewriting quotes after she leaves.",
    ratings: ratings(4, 2, 1, 3, 5, 4, 3, 2, 1, 2, 5, 3),
    answers: answers([
      "Growers call me when a machine choice is unclear. I matched a dairy to a baler that fit their acreage, and they reordered the next season.",
      "I want to understand the equipment well enough to explain the failure. I do not want to be the mechanic all day.",
      "I lose track of time walking a yard with a customer until the right machine is obvious.",
      "I want the practical reason it failed. A lab study is too slow.",
      "Helping the customer decide matters most. Money follows that decision. Creative freedom loses.",
      "A day of original design would drain me.",
      "Writing long reports after the deal is done drains me.",
      "I coach new reps. Caregiving is not the day.",
      "Hybrid out of Yakima, Washington: on the road two days, an office with a door the other days, and customers who pick up the phone.",
      "Yes. I want to lead the conversation and persuade toward a decision.",
      "I do my best work around other people.",
      "The quote and the delivery date have to be accurate. I do not want to own the whole ledger.",
      "I change the plan with the customer, then I fix the paperwork.",
      "The lowest yearly pay I can accept is $90,000 with commission. The floor moves down only for a territory I can drive in a day.",
      "I want a craft I know, with new farms inside it.",
      "I will refuse nights in a warehouse, a product I would not put on my own place, and a manager who rewrites quotes after I leave.",
      "I push the point on the numbers and leave the ego alone.",
      "I have twenty-two years of paid equipment sales. My headline is a sales lead who fits a machine to a farm.",
      "I let the loud day end, then I call the customer back with one clear option.",
      "I want time around the equipment, not a day turning wrenches.",
      "I learn enough to be credible, then I move.",
      "I would not write, design, or make things if nobody asked.",
      "I will take a hard negotiation. I do not want to mediate a family fight.",
      "Yes. I want to negotiate the deal and own its outcome.",
      "I want the order checked. I do not want to be the only process owner.",
    ]),
  },
];

export type ScoredIntake = IntakePersona & { interest: InterestScore };

export function scoreIntake(persona: IntakePersona): ScoredIntake {
  if (persona.ratings.length !== 12) {
    throw new Error(`${persona.id} has ${persona.ratings.length} ratings`);
  }
  return { ...persona, interest: scoreInterests(persona.ratings) };
}

const SCORE_LETTERS: HollandLetter[] = ["R", "I", "A", "S", "E", "C"];

function scoreLine(interest: InterestScore): string {
  return SCORE_LETTERS.map((letter) => `${letter} ${interest.scores[letter].toFixed(2)}`).join("  ");
}

/** Plain-text review of every answer and every derived datapoint. Stable across runs. */
export function intakeReport(personas: readonly IntakePersona[] = INTAKE_PERSONAS): string {
  const scored = personas.map(scoreIntake);
  const lines: string[] = [
    "Victor intake questionnaire — fixed persona baseline",
    "Fixture: bot/lib/intake-personas.ts",
    "Scoring: scoreInterests in bot/lib/riasec.ts. Each Holland letter is the average of its two ratings.",
    "Rating order matches interview questions 2, 4, 6, 8, 10, 12, 20, 21, 22, 23, 24, and 25.",
    "Recreate this result with npm test. The test fails when this text changes.",
    "To compare a later period, copy bot/lib/intake-personas.golden.txt before you change the fixture.",
    "",
    `People: ${scored.length}. No paid work history: ${scored.filter((persona) => !persona.paidWorkHistory).length}.`,
    "",
    "Summary",
  ];
  for (const persona of scored) {
    lines.push(
      [
        persona.name,
        persona.industry,
        persona.paidWorkHistory ? `${persona.yearsExperience} paid years` : "no paid work",
        persona.workMode,
        persona.location,
        `floor ${persona.incomeFloor}`,
        `code ${persona.interest.code}`,
        scoreLine(persona.interest),
      ].join(" | "),
    );
  }
  for (const persona of scored) {
    lines.push("");
    lines.push(`${"=".repeat(72)}`);
    lines.push(`${persona.name} (${persona.id})`);
    lines.push(persona.situation);
    lines.push(`Age: ${persona.age}`);
    lines.push(`Industry: ${persona.industry}`);
    lines.push(`Paid work history: ${persona.paidWorkHistory ? "yes" : "no"}`);
    lines.push(`Years of paid work: ${persona.yearsExperience}`);
    lines.push(`Headline: ${persona.headline}`);
    lines.push(`Location: ${persona.location}`);
    lines.push(`Work mode: ${persona.workMode}`);
    lines.push(`Income floor: ${persona.incomeFloor}`);
    lines.push(`Non-negotiables: ${persona.nonnegotiables}`);
    lines.push(`Holland code: ${persona.interest.code}`);
    lines.push(`Holland scores (1–5 average): ${scoreLine(persona.interest)}`);
    lines.push(
      `Top families: ${persona.interest.families.map((family) => `${family.letter}: ${family.summary}`).join(" ")}`,
    );
    lines.push("Ratings: " + persona.ratings.join(", "));
    lines.push("Answers:");
    persona.answers.forEach((answer, index) => {
      const question = QUESTIONS[index];
      lines.push(`${index + 1}. [${question?.construct}] ${question?.prompt}`);
      lines.push(`   ${answer}`);
    });
  }
  lines.push("");
  return lines.join("\n");
}
