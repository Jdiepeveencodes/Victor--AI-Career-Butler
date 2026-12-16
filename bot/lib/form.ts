export type FormAnswer = { label: string; value: string };

export type PreparedApplication = {
  applicationUrl: string;
  needsLogin: boolean;
  answers: FormAnswer[];
  unanswered: string[];
  /** Set when the page is a posting or a sign-in wall, not a form Victor can fill. */
  blocked: string | null;
};

const LOGIN = /sign in to (see|view|continue|apply)|log in to (see|view|continue|apply)|create an account to apply/i;

const PAGE_HEADERS = { accept: "text/html", "user-agent": "VictorCareerAgent/0.1" };

/** Open a posting, follow one public apply link, and stop when the employer form is not on the page. */
export async function openApplication(startUrl: string, facts: ResumeFacts): Promise<PreparedApplication> {
  const first = await readPage(startUrl);
  if (first === undefined) {
    return { applicationUrl: startUrl, needsLogin: false, answers: [], unanswered: [], blocked: "The application page could not be opened." };
  }
  let prepared = prepareFromHtml(first.url, first.html, facts);
  if (prepared.blocked === null && !prepared.needsLogin && prepared.applicationUrl !== first.url) {
    const next = await readPage(prepared.applicationUrl);
    if (next !== undefined) prepared = prepareFromHtml(next.url, next.html, facts);
  }
  return prepared;
}

async function readPage(url: string): Promise<{ url: string; html: string } | undefined> {
  try {
    const response = await fetch(url, { headers: PAGE_HEADERS, redirect: "follow", signal: AbortSignal.timeout(12000) });
    return { url: response.url || url, html: await response.text() };
  } catch {
    return undefined;
  }
}

/** Read a public application page and match routine fields to facts already on the resume. */
export function prepareFromHtml(pageUrl: string, html: string, facts: ResumeFacts): PreparedApplication {
  const applicationUrl = applyUrl(html, pageUrl) ?? pageUrl;
  if (isLogin(pageUrl, html)) {
    return { applicationUrl, needsLogin: true, answers: [], unanswered: [], blocked: "The form needs a sign-in. Victor did not bypass it." };
  }
  const labels = fieldLabels(html).filter((label) => !/job title, company or skill|search jobs/i.test(label)).slice(0, 24);
  const blocked = hiddenApply(pageUrl, html, labels, applicationUrl);
  if (blocked !== null) return { applicationUrl, needsLogin: false, answers: [], unanswered: [], blocked };
  const answers: FormAnswer[] = [];
  const unanswered: string[] = [];
  for (const label of labels) {
    const value = answerFor(label, facts);
    if (value === "") unanswered.push(label);
    else answers.push({ label, value });
  }
  return { applicationUrl, needsLogin: false, answers, unanswered, blocked: null };
}

function hiddenApply(pageUrl: string, html: string, labels: string[], applicationUrl: string): string | null {
  if (labels.length > 0) return null;
  if (/cf-turnstile|turnstile|apply-auth|sign in|log in|create an account/i.test(html)) {
    return "The job board does not show the employer form. Apply stays behind a sign-in or a human check. Victor did not bypass it.";
  }
  if (applicationUrl === pageUrl) return "This page is the posting, not the employer form. No application fields were on it.";
  return null;
}

export type ResumeFacts = {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  address: string;
};

export function factsFromResume(resume: string, location: string): ResumeFacts {
  const lines = resume.split(/\n/).map((line) => line.trim()).filter((line) => line !== "");
  const name = lines.find((line) => /^[A-Za-z][A-Za-z.'-]+(?: [A-Za-z][A-Za-z.'-]+){1,3}$/.test(line)) ?? "";
  return {
    name,
    email: resume.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "",
    phone: resume.match(/\b\d{3}[-.)]\s*\d{3}[-.]\d{4}\b/)?.[0] ?? "",
    location,
    linkedin: resume.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i)?.[0] ?? linkedinPath(resume),
    address: lines.find((line) => /\d{1,6}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,5}\s+(?:st|street|rd|road|ave|avenue|blvd|ln|lane|way|dr|drive)\b/i.test(line)) ?? "",
  };
}

function linkedinPath(resume: string): string {
  const path = resume.match(/linkedin\.com\/in\/[A-Za-z0-9_-]+/i)?.[0];
  return path === undefined ? "" : `https://${path}`;
}

function applyUrl(html: string, pageUrl: string): string | undefined {
  for (const match of html.matchAll(/href=["']([^"']+)["']/gi)) {
    const href = match[1] ?? "";
    if (!/apply|greenhouse|lever\.co|ashbyhq|myworkdayjobs|smartrecruiters|icims/i.test(href)) continue;
    try {
      const url = new URL(href, pageUrl);
      if (url.protocol === "https:") return url.toString();
    } catch {
      continue;
    }
  }
  return undefined;
}

function fieldLabels(html: string): string[] {
  const labels: string[] = [];
  for (const match of html.matchAll(/<(?:label|legend)\b[^>]*>([\s\S]*?)<\/(?:label|legend)>/gi)) {
    const text = match[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "";
    if (text.length >= 2 && text.length <= 80) labels.push(text);
  }
  for (const match of html.matchAll(/placeholder=["']([^"']{2,80})["']/gi)) {
    const text = match[1]?.trim() ?? "";
    if (text !== "") labels.push(text);
  }
  return [...new Set(labels)];
}

function answerFor(label: string, facts: ResumeFacts): string {
  const text = label.toLowerCase();
  if (/e-?mail/.test(text) && facts.email !== "") return facts.email;
  if (/phone|mobile/.test(text) && facts.phone !== "") return facts.phone;
  if (/linkedin/.test(text) && facts.linkedin !== "") return facts.linkedin;
  if (/\baddress|street\b/.test(text) && facts.address !== "") return facts.address;
  if (/first name/.test(text) && facts.name !== "") return facts.name.split(" ")[0] ?? "";
  if (/last name/.test(text) && facts.name !== "") return facts.name.split(" ").slice(1).join(" ");
  if (/\bname\b/.test(text) && facts.name !== "") return facts.name;
  if (/city|location/.test(text) && facts.location !== "") return facts.location;
  return "";
}

function isLogin(pageUrl: string, html: string): boolean {
  try {
    const path = new URL(pageUrl).pathname.toLowerCase();
    if (path.includes("/login") || path.includes("/signin") || path.includes("/sign-in")) return true;
  } catch {
    return false;
  }
  return LOGIN.test(html.slice(0, 8000));
}
