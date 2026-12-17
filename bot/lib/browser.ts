import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import type { PreparedApplication, ResumeFacts } from "./form.js";

const DEBUG_PORT = 9333;
const PROFILE = "/home/ubuntu/.config/victor-apply-chrome";
const CHROME = "/usr/bin/google-chrome-stable";

type CdpResult = Record<string, unknown>;
type Waiter = { resolve: (value: CdpResult) => void; reject: (error: Error) => void };

let socket: WebSocket | undefined;
let pageSocketUrl = "";
let nextId = 1;
const waiters = new Map<number, Waiter>();
let starting: Promise<void> | undefined;
let pausedForPerson = false;
let pausedPage: BrowserPage | undefined;
let pausedShot: Buffer | undefined;

export type BrowserPage = {
  pageUrl: string;
  title: string;
  needsSignIn: boolean;
  hasFields: boolean;
  text: string;
};

type PageSnapshot = {
  href: string;
  title: string;
  text: string;
  hasPassword: boolean;
  hasChallenge: boolean;
  hasAccountGate: boolean;
  hasFields: boolean;
};

/** A visible password, a login URL, a human check, or an account wall needs the person. */
export function signInRequired(url: string, text: string, hasPassword: boolean, hasChallenge = false): boolean {
  if (hasPassword || hasChallenge) return true;
  if (/\/(login|signin|sign-in|signup|sign-up|create-account|auth)(?:\/|$|\?|#)/i.test(url)) return true;
  if (/cdn-cgi\/challenge|challenges\.cloudflare\.com/i.test(url)) return true;
  return /sign in to|log in to|create an account|verify you are human|verify you.?re human|just a moment|checking your browser/i.test(text.slice(0, 4000));
}

export function browserViewUrl(): string {
  const port = process.env.PORT?.trim() || "3000";
  const slug = process.env.VICTOR_SLUG?.trim() || "Victor--AI-Career-Butler";
  return `http://127.0.0.1:${port}/${slug}/v1/channels/browser/view`;
}

type SignInHandoff = PreparedApplication & {
  needsSignIn: boolean;
  submitted: false;
  browserUrl?: string;
  pageUrl?: string;
  filled?: string[];
  where?: string;
};

const IN_CHAT = "minimized in the chat, above the message box";
const WINDOW = "Victor's Chrome window. Finish the check there, then reply continue.";

/** Open the employer page when a sign-in or a human check hides the form. */
export async function handoffSignIn(prepared: PreparedApplication, facts: ResumeFacts): Promise<SignInHandoff> {
  const wall = prepared.needsLogin || (prepared.blocked !== null && /sign-in|human check|account/i.test(prepared.blocked));
  if (!wall) return { ...prepared, needsSignIn: false, submitted: false as const };
  try {
    const browser = await openApplyBrowser(prepared.applicationUrl);
    if (browser.needsSignIn) {
      return {
        ...prepared,
        needsSignIn: true,
        browserUrl: browser.viewUrl,
        pageUrl: browser.pageUrl,
        where: WINDOW,
        submitted: false as const,
      };
    }
    const filled = await fillBrowser(facts);
    return {
      ...prepared,
      needsSignIn: false,
      needsLogin: false,
      blocked: null,
      browserUrl: browser.viewUrl,
      pageUrl: browser.pageUrl,
      where: IN_CHAT,
      filled,
      submitted: false as const,
    };
  } catch {
    return { ...prepared, needsSignIn: true, browserUrl: browserViewUrl(), where: WINDOW, submitted: false as const };
  }
}

/** Open Victor's browser on the application page. Sign-in is left for the person. */
export async function openApplyBrowser(url: string): Promise<BrowserPage & { viewUrl: string }> {
  await ensureBrowser();
  await send("Page.navigate", { url });
  await waitForLoad(url);
  const before = await snapshot();
  const alreadyLogin = pageNeedsSignIn(before) && (/\/(login|signin|sign-in|signup|auth)\b/i.test(before.href) || before.hasPassword || before.hasAccountGate);
  if (!alreadyLogin) {
    const target = await evaluate<ApplyTarget | null>(APPLY_TARGET);
    if (target !== null) {
      await clickBrowser(target.x, target.y);
      await delay(700);
      await followOpenedPage(before.href);
      const opened = pageNeedsSignIn(await snapshot());
      if (!opened) {
        const again = await evaluate<ApplyTarget | null>(APPLY_TARGET);
        if (again !== null) await clickBrowser(again.x, again.y);
        await delay(800);
        await followOpenedPage(before.href);
      }
    }
  }
  const page = await readBrowser();
  if (page.needsSignIn) {
    const held = await holdForPerson(page);
    return { ...held, viewUrl: browserViewUrl() };
  }
  return { ...page, viewUrl: browserViewUrl() };
}

/** Read the live page again after the person finishes the check in the Chrome window. */
export async function resumeAndRead(): Promise<BrowserPage> {
  pausedForPerson = false;
  const page = await readBrowser();
  if (page.needsSignIn) return holdForPerson(page);
  return page;
}

export function browserHold(): { paused: boolean; page?: BrowserPage } {
  return { paused: pausedForPerson, page: pausedPage };
}

export async function readBrowser(): Promise<BrowserPage> {
  await ensureBrowser();
  const page = await snapshot();
  const text = `${page.title}\n${page.text}`;
  return {
    pageUrl: page.href,
    title: page.title,
    needsSignIn: pageNeedsSignIn(page),
    hasFields: page.hasFields,
    text: text.slice(0, 1500),
  };
}

function pageNeedsSignIn(page: PageSnapshot): boolean {
  return page.hasAccountGate || signInRequired(page.href, `${page.title}\n${page.text}`, page.hasPassword, page.hasChallenge);
}

async function snapshot(): Promise<PageSnapshot> {
  return evaluate<PageSnapshot>(PAGE_SNAPSHOT);
}

/** Fill visible routine fields. Password fields are never written. */
export async function fillBrowser(facts: ResumeFacts): Promise<string[]> {
  await ensureBrowser();
  const page = await readBrowser();
  if (page.needsSignIn) return [];
  return evaluate<string[]>(fillExpression(facts));
}

export async function clickBrowser(x: number, y: number): Promise<void> {
  if (pausedForPerson) throw new Error("Finish the check in Victor's Chrome window, then reply continue.");
  await ensureBrowser();
  const point = { x: Math.round(x), y: Math.round(y), button: "left", clickCount: 1 };
  await send("Input.dispatchMouseEvent", { ...point, type: "mousePressed" });
  await send("Input.dispatchMouseEvent", { ...point, type: "mouseReleased" });
}

/** Type into the field the person focused. The text is not stored or returned. */
export async function typeBrowser(text: string): Promise<void> {
  if (pausedForPerson) throw new Error("Finish the check in Victor's Chrome window, then reply continue.");
  await ensureBrowser();
  await send("Input.insertText", { text });
}

export async function browserShot(): Promise<Buffer | undefined> {
  if (pausedForPerson) return pausedShot;
  try {
    await ensureBrowser();
    const shot = await send("Page.captureScreenshot", { format: "png" });
    const data = shot.data;
    return typeof data === "string" ? Buffer.from(data, "base64") : undefined;
  } catch {
    return undefined;
  }
}

async function holdForPerson(page: BrowserPage): Promise<BrowserPage> {
  try {
    const shot = await send("Page.captureScreenshot", { format: "png" });
    const data = shot.data;
    if (typeof data === "string") pausedShot = Buffer.from(data, "base64");
  } catch {
    // The last preview is enough while the person uses the window.
  }
  pausedPage = { ...page, needsSignIn: true };
  pausedForPerson = true;
  const current = socket;
  socket = undefined;
  pageSocketUrl = "";
  for (const [id, waiter] of waiters) {
    waiters.delete(id);
    waiter.reject(new Error("Paused for a human check."));
  }
  current?.close();
  return pausedPage;
}

async function headlessVersion(): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`, { signal: AbortSignal.timeout(500) });
    if (!response.ok) return false;
    const body = await response.json() as { Browser?: string; "User-Agent"?: string };
    return /headless/i.test(`${body.Browser ?? ""} ${body["User-Agent"] ?? ""}`);
  } catch {
    return false;
  }
}

function stopHeadlessVictor(): void {
  let entries: string[] = [];
  try {
    entries = readdirSync("/proc");
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    let command = "";
    try {
      command = readFileSync(`/proc/${entry}/cmdline`, "utf8").replaceAll("\0", " ");
    } catch {
      continue;
    }
    if (!command.includes("victor-apply-chrome") || !command.includes("--headless") || !command.includes("remote-debugging-port=9333")) continue;
    try {
      process.kill(Number(entry), "SIGTERM");
    } catch {
      // The process already exited.
    }
  }
}

async function ensureBrowser(): Promise<void> {
  if (pausedForPerson) throw new Error("Victor's browser is waiting in the Chrome window.");
  if (socket !== undefined && socket.readyState === WebSocket.OPEN) return;
  if (starting !== undefined) return starting;
  starting = connectBrowser().finally(() => {
    starting = undefined;
  });
  return starting;
}

async function connectBrowser(): Promise<void> {
  let version = await debugVersion();
  if (version !== undefined && await headlessVersion()) {
    stopHeadlessVictor();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (await debugVersion() === undefined) break;
      await delay(200);
    }
    version = undefined;
  }
  if (version === undefined) {
    const child = spawn(CHROME, [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--password-store=basic",
      "--force-device-scale-factor=1",
      "--start-maximized",
      "--window-size=1280,800",
      "--window-position=40,40",
      `--user-data-dir=${PROFILE}`,
      `--remote-debugging-port=${DEBUG_PORT}`,
      "--remote-debugging-address=127.0.0.1",
      "about:blank",
    ], {
      detached: true,
      stdio: "ignore",
      env: { ...process.env, DISPLAY: process.env.DISPLAY || ":1" },
    });
    child.unref();
    version = await waitForVersion();
  }
  if (version === undefined) throw new Error("Victor's browser did not start.");
  const list = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((response) => response.json()) as { type?: string; webSocketDebuggerUrl?: string }[];
  const page = list.find((entry) => entry.type === "page" && entry.webSocketDebuggerUrl);
  if (page?.webSocketDebuggerUrl === undefined) throw new Error("Victor's browser has no page.");
  await usePage(page.webSocketDebuggerUrl);
}

async function followOpenedPage(previousUrl: string): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const list = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)
      .then((response) => response.json()) as { type?: string; url?: string; webSocketDebuggerUrl?: string }[];
    const pages = list.filter((entry) => entry.type === "page" && entry.webSocketDebuggerUrl);
    const login = pages.find((entry) => /login|signin|sign-in|signup|auth|accounts\./i.test(entry.url ?? ""));
    const moved = pages.find((entry) => entry.url !== undefined && entry.url !== previousUrl && entry.url !== "about:blank");
    const target = login ?? moved;
    if (target?.webSocketDebuggerUrl !== undefined && target.webSocketDebuggerUrl !== pageSocketUrl) {
      await usePage(target.webSocketDebuggerUrl);
      return;
    }
    await delay(300);
  }
}

async function usePage(wsUrl: string): Promise<void> {
  if (pageSocketUrl === wsUrl && socket !== undefined && socket.readyState === WebSocket.OPEN) return;
  if (socket !== undefined) {
    socket.close();
    socket = undefined;
  }
  await openSocket(wsUrl);
  pageSocketUrl = wsUrl;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
}

async function waitForVersion(): Promise<{ webSocketDebuggerUrl: string } | undefined> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const version = await debugVersion();
    if (version !== undefined) return version;
    await delay(250);
  }
  return undefined;
}

async function debugVersion(): Promise<{ webSocketDebuggerUrl: string } | undefined> {
  try {
    const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`, { signal: AbortSignal.timeout(500) });
    if (!response.ok) return undefined;
    const body = await response.json() as { webSocketDebuggerUrl?: string };
    return body.webSocketDebuggerUrl ? { webSocketDebuggerUrl: body.webSocketDebuggerUrl } : undefined;
  } catch {
    return undefined;
  }
}

function openSocket(url: string): Promise<void> {
  const next = new WebSocket(url);
  socket = next;
  next.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as { id?: number; result?: CdpResult; error?: { message?: string } };
    if (message.id === undefined || !waiters.has(message.id)) return;
    const waiter = waiters.get(message.id);
    waiters.delete(message.id);
    if (message.error) waiter?.reject(new Error(message.error.message ?? "Browser command failed."));
    else waiter?.resolve(message.result ?? {});
  });
  next.addEventListener("close", () => {
    if (socket === next) socket = undefined;
  });
  return new Promise((resolve, reject) => {
    next.addEventListener("open", () => resolve());
    next.addEventListener("error", () => reject(new Error("Victor's browser connection failed.")));
  });
}

function send(method: string, params: Record<string, unknown> = {}): Promise<CdpResult> {
  const current = socket;
  if (current === undefined || current.readyState !== WebSocket.OPEN) return Promise.reject(new Error("Victor's browser is not connected."));
  const id = nextId;
  nextId += 1;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiters.delete(id);
      reject(new Error(`${method} timed out.`));
    }, 8000);
    waiters.set(id, {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
    current.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate<T>(expression: string): Promise<T> {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true });
  const remote = result.result;
  if (typeof remote === "object" && remote !== null && "value" in remote) return remote.value as T;
  throw new Error("Victor's browser returned an empty page.");
}

async function waitForLoad(expectedUrl?: string): Promise<void> {
  let expectedHost = "";
  if (expectedUrl !== undefined) {
    try {
      expectedHost = new URL(expectedUrl).hostname;
    } catch {
      expectedHost = "";
    }
  }
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      const state = await evaluate<{ ready: string; href: string }>("({ ready: document.readyState, href: location.href })");
      const ready = state.ready === "complete";
      const leftBlank = state.href !== "about:blank";
      const host = expectedHost === "" || new URL(state.href).hostname === expectedHost;
      if (ready && leftBlank && host) return;
    } catch {
      // The page is still navigating.
    }
    await delay(400);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const PAGE_SNAPSHOT = `(() => {
  const shown = (node) => {
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 8 && rect.height > 8;
  };
  return {
    href: location.href,
    title: document.title || "",
    text: document.body ? document.body.innerText.slice(0, 4000) : "",
    hasPassword: [...document.querySelectorAll("input[type=password]")].some(shown),
    hasChallenge: [...document.querySelectorAll("iframe[src*='turnstile'], iframe[src*='recaptcha'], iframe[src*='hcaptcha'], iframe[src*='challenges.cloudflare.com'], .cf-turnstile, #challenge-running, #cf-challenge-running")].some(shown) || /just a moment|checking your browser|verify you are human/i.test((document.body && document.body.innerText || "").slice(0, 2000)),
    hasAccountGate: [...document.querySelectorAll("dialog[open], [role=dialog]")].some((node) => {
      if (!shown(node)) return false;
      return /sign in|log in|create an account|create a free|upload your résumé|upload your resume/i.test(node.innerText || "");
    }),
    hasFields: [...document.querySelectorAll("input,textarea,select")].some((node) => {
      const type = (node.getAttribute("type") || "").toLowerCase();
      if (type === "hidden" || type === "password" || type === "submit" || type === "button" || type === "search") return false;
      return shown(node);
    })
  };
})()`;

type ApplyTarget = { x: number; y: number };

const APPLY_TARGET = `(() => {
  const controls = [...document.querySelectorAll("a,button")].filter((node) => {
    const text = (node.innerText || "").trim();
    if (!/^apply\\b/i.test(text)) return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 8 && rect.height > 8;
  });
  const rank = (node) => {
    const text = (node.innerText || "").trim();
    const href = node.getAttribute("href") || "";
    let score = node.getBoundingClientRect().width;
    if (node.tagName === "BUTTON") score += 1000;
    if (/^apply now\\b/i.test(text)) score += 500;
    if (href.startsWith("#")) score -= 800;
    return score;
  };
  controls.sort((a, b) => rank(b) - rank(a));
  const control = controls[0];
  if (!control) return null;
  control.scrollIntoView({ block: "center", inline: "center" });
  const rect = control.getBoundingClientRect();
  return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
})()`;

function fillExpression(facts: ResumeFacts): string {
  return `(() => {
    const facts = ${JSON.stringify(facts)};
    const filled = [];
    for (const input of document.querySelectorAll("input,textarea")) {
      const type = (input.getAttribute("type") || "").toLowerCase();
      if (type === "password" || type === "hidden" || type === "checkbox" || type === "radio" || type === "file") continue;
      const label = ((input.labels && input.labels[0] && input.labels[0].innerText) || input.placeholder || input.name || "").trim();
      const key = label.toLowerCase();
      let value = "";
      if (/e-?mail/.test(key)) value = facts.email;
      else if (/phone|mobile/.test(key)) value = facts.phone;
      else if (/linkedin/.test(key)) value = facts.linkedin;
      else if (/address|street/.test(key)) value = facts.address;
      else if (/first name/.test(key)) value = facts.name.split(" ")[0] || "";
      else if (/last name/.test(key)) value = facts.name.split(" ").slice(1).join(" ");
      else if (/\\bname\\b/.test(key)) value = facts.name;
      else if (/city|location/.test(key)) value = facts.location;
      if (!value) continue;
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      filled.push(label);
    }
    return filled;
  })()`;
}
