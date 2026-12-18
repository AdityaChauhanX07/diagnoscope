import { useStored } from "./components/hooks";
import { mistakeTitle } from "./format";
import type { Pattern, QuestionData } from "./types";

// A teacher's edits to one group: their message, approval, and the group it
// was merged into, if any.
export type Draft = { text?: string; approved?: boolean; into?: number };
export type Drafts = Record<number, Draft>;

const NO_DRAFTS: Drafts = {};

// A class opened from a results file has drafts of its own, so opening
// another class starts a fresh review.
export const reviewKey = (data: { question: number; id?: string }) =>
  data.id ?? `q${data.question}`;

export const useDrafts = (key: string) => useStored(`drafts:${key}`, NO_DRAFTS);

export const approvedCount = (drafts: Drafts) =>
  Object.values(drafts).filter((d) => d.approved && d.into === undefined).length;

// Some hints already end with the question the model was asked to add.
export const defaultMessage = (p: Pattern) =>
  p.hint && p.question && p.hint.includes(p.question)
    ? p.hint
    : [p.hint, p.question].filter(Boolean).join("\n\n");

export const groupSize = (patterns: Pattern[]) => patterns.reduce((sum, p) => sum + p.size, 0);

function csvField(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

/** The review of one assignment: which groups need a message, and what the
 * teacher has done with them so far. */
export function useReview(data: QuestionData) {
  const [drafts, setDrafts] = useDrafts(reviewKey(data));
  const into = (p: Pattern) => drafts[p.group]?.into;
  const mistakes = data.patterns.filter((p) => !p.rare && p.likely_cause && into(p) === undefined);
  const approved = mistakes.filter((p) => drafts[p.group]?.approved);
  const parts = (p: Pattern) => data.patterns.filter((q) => into(q) === p.group);
  const message = (p: Pattern) => drafts[p.group]?.text ?? defaultMessage(p);
  // Submissions a mistake's feedback goes to, counting groups merged into it.
  const reach = (p: Pattern) => p.size + groupSize(parts(p));
  const smaller = data.patterns.filter((p) => !p.rare && !p.likely_cause);
  const rare = data.patterns.filter((p) => p.rare);

  const update = (group: number, change: Draft) =>
    setDrafts({ ...drafts, [group]: { ...drafts[group], ...change } });

  // Groups already merged into the one being moved go with it.
  const merge = (group: number, target: number | undefined) => {
    const next = { ...drafts, [group]: { ...drafts[group], into: target } };
    for (const p of data.patterns) {
      if (target !== undefined && next[p.group]?.into === group) {
        next[p.group] = { ...next[p.group], into: target };
      }
    }
    setDrafts(next);
  };

  const exportCsv = () => {
    const lines = [["submission_id", "group", "mistake", "feedback"].join(",")];
    for (const p of approved) {
      for (const q of [p, ...parts(p)]) {
        for (const id of q.members) {
          lines.push([id, p.group, mistakeTitle(p), message(p)].map(csvField).join(","));
        }
      }
    }
    download(
      `${data.id ? data.function : `q${data.question}`}-messages.csv`,
      lines.join("\n") + "\n",
    );
  };

  const drafted = mistakes.reduce((sum, p) => sum + reach(p), 0);
  return {
    drafts,
    mistakes,
    approved,
    smaller,
    rare,
    parts,
    reach,
    // Submissions under any drafted mistake, under an approved one, and in
    // groups no mistake covers yet.
    students: {
      drafted,
      approved: approved.reduce((sum, p) => sum + reach(p), 0),
      remaining: data.counts.grouped - drafted,
    },
    message,
    update,
    merge,
    exportCsv,
  };
}
