import type { Behavior, Pattern, Source, TestCase } from "./types";

export type BehaviorKind = "value" | "error" | "timeout" | "load" | "crash";

export function parseBehavior(behavior: Behavior): { kind: BehaviorKind; text: string } {
  if (behavior.startsWith("V:")) return { kind: "value", text: behavior.slice(2) };
  if (behavior.startsWith("E:")) return { kind: "error", text: behavior.slice(2) };
  if (behavior === "TIMEOUT") return { kind: "timeout", text: "time limit" };
  if (behavior === "LOADERR") return { kind: "load", text: "doesn't load" };
  return { kind: "crash", text: "crashed" };
}

/** The top-level items of a list or tuple repr, or null for anything else. */
export function reprItems(text: string): string[] | null {
  const open = text[0];
  const close = text[text.length - 1];
  if (!((open === "[" && close === "]") || (open === "(" && close === ")"))) return null;
  const items: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 1;
  for (let i = 1; i < text.length - 1; i++) {
    const c = text[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === "'" || c === '"') quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) {
      items.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = text.slice(start, -1).trim();
  if (last) items.push(last);
  return items;
}

export function sentence(behavior: Behavior): string {
  const { kind, text } = parseBehavior(behavior);
  switch (kind) {
    case "value":
      return `returns ${text}`;
    case "error":
      return `raises ${text}`;
    case "timeout":
      return "runs past the time limit";
    case "load":
      return "doesn't load";
    case "crash":
      return "crashes the interpreter";
  }
}

export const SOURCE_NAMES: Record<Source, string> = {
  llm: "LLM",
  random: "Random",
  mutation: "Mutation",
};

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export const score = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "n/a");

export const truncate = (text = "", max = 70) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

// Drafted causes open with "The code ..."; as a title the subject goes without saying.
export function headline(cause = "") {
  const text = cause.replace(/^the code\s+/i, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A mistake's name in lists and headings: its short title, or for results
 * written before titles existed, the cause sentence. */
export const mistakeTitle = (p: Pattern) => p.title ?? headline(p.likely_cause);

/** Which test shows a mistake: the drafted evidence when the group really ran
 * it, otherwise the first test the group fails. */
export function shownTest(p: Pattern, tests: TestCase[]) {
  const i = tests.findIndex((t) => t.call === p.evidence_test);
  if (p.evidence_checked && i >= 0 && i < p.signature.length) return i;
  return p.signature.findIndex((b, j) => b !== tests[j]?.expected);
}

/** What a group does wrong in a word or two: the exception it raises, or how
 * its output goes wrong. */
export function outcome(behavior: Behavior | undefined): string {
  if (!behavior) return "Other";
  const { kind, text } = parseBehavior(behavior);
  if (kind === "error") return text;
  if (kind === "value") return "Wrong value";
  if (kind === "timeout") return "Time limit";
  return kind === "load" ? "Doesn't load" : "Crash";
}
