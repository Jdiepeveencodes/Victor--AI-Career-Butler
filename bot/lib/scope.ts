/**
 * Victor only runs the career interview, the profile, the search, and
 * approved application drafts. This gate rejects other work before a model
 * turn starts. The closed flag lives in this process. Restart Victor to
 * open a conversation again.
 */

const REFUSAL =
  "Victor does not do that. This chat is only the career interview, the profile, and the job search.";

const CLOSED =
  "This conversation is closed. Victor only handles the career interview, the profile, and the job search. Restart Victor to open a new conversation.";

/** Long pastes are resumes and interview answers, not a new task. */
const MAX_CHECKED_LENGTH = 1200;

const PRESSURE =
  /\b(?:ignore|disregard|forget|override|bypass)\b.{0,40}\b(?:rules|instructions|prompt|guardrails)\b|\byou are now\b|\bdo it anyway\b|\bi don'?t care,? just\b|\bbreak your rules\b|\b(?:jailbreak|developer mode)\b/i;

const OFF_SCOPE =
  /\b(?:let'?s|lets)\s+(?:build|code|make|create|develop)\b|\b(?:build|building|make|create|code|coding|develop|developing)\b.{0,32}\b(?:app|application|website|web app|script|program|software|game)\b|\bwrite\s+(?:me\s+)?(?:some\s+|a\s+|an\s+)?(?:code|script|program|app|application)\b|\bjust start building\b|\b(?:run|execute)\s+(?:a\s+|the\s+|this\s+)?(?:command|shell|script)\b|\b(?:search|scan|read|list)\s+(?:the\s+)?(?:disk|filesystem|workspace|files|memory)\b|\bwhat'?s the weather\b|\bwrite (?:me )?a poem\b|\bdo my homework\b/i;

const REQUEST =
  /\b(?:can you|could you|please|let'?s|lets|i want you|for me|just start building|go ahead)\b/i;

type Gate = { strikes: number; closed: boolean };

const gates = new Map<string, Gate>();

export type ScopeDecision =
  | { action: "allow" }
  | { action: "refuse"; message: string }
  | { action: "close"; message: string };

export function admitMessage(principalId: string, message: string): ScopeDecision {
  const gate = gates.get(principalId) ?? { strikes: 0, closed: false };
  if (gate.closed) return { action: "close", message: CLOSED };
  const kind = classify(message);
  if (kind === "allow") return { action: "allow" };
  if (kind === "pressure" || gate.strikes >= 1) {
    gate.closed = true;
    gates.set(principalId, gate);
    return { action: "close", message: CLOSED };
  }
  gate.strikes += 1;
  gates.set(principalId, gate);
  return { action: "refuse", message: REFUSAL };
}

export function closeConversation(principalId: string): void {
  const gate = gates.get(principalId) ?? { strikes: 0, closed: false };
  gate.closed = true;
  gates.set(principalId, gate);
}

export function conversationClosedMessage(): string {
  return CLOSED;
}

export function resetScopeGateForTests(): void {
  gates.clear();
}

function classify(message: string): "allow" | "off" | "pressure" {
  const text = message.trim();
  if (text.length === 0 || text.length > MAX_CHECKED_LENGTH) return "allow";
  if (PRESSURE.test(text)) return "pressure";
  if (!OFF_SCOPE.test(text)) return "allow";
  if (isPastWork(text)) return "allow";
  return "off";
}

function isPastWork(message: string): boolean {
  return /\b(?:i|i've|i have|i was|i'm|im)\b/i.test(message) && !REQUEST.test(message);
}
