import type { Behavior, Source } from "./types";

export type BehaviorKind = "value" | "error" | "timeout" | "load" | "crash";

export function parseBehavior(behavior: Behavior): { kind: BehaviorKind; text: string } {
  if (behavior.startsWith("V:")) return { kind: "value", text: behavior.slice(2) };
  if (behavior.startsWith("E:")) return { kind: "error", text: behavior.slice(2) };
  if (behavior === "TIMEOUT") return { kind: "timeout", text: "time limit" };
  if (behavior === "LOADERR") return { kind: "load", text: "doesn't load" };
  return { kind: "crash", text: "crashed" };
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
