// Mirrors what scripts/export_site.py writes to public/data.

// "V:<repr>", "E:<ExceptionType>", "TIMEOUT", "LOADERR" or "CRASH".
export type Behavior = string;

export type Source = "llm" | "random" | "mutation";

export interface Counts {
  attempts: number;
  buggy: number;
  passing: number;
  grouped: number;
  correct: number;
  baselineGroups: number;
  finalGroups: number;
  originalTests: number;
  testsAdded: number;
  // Groups with a drafted cause and hint, and correct attempts flagged.
  mistakes: number;
  // Failing submissions in those groups; missing from older results files.
  covered?: number;
  flagged: number;
}

export interface QuestionSummary extends Counts {
  question: number;
  title: string;
  function: string;
}

export interface TestCase {
  call: string;
  expected: Behavior;
  original: boolean;
}

export interface AddedTest {
  round: number;
  call: string;
  source: Source;
  separated: number;
  gain: number;
  status: "ok" | "flagged";
  disagree: number;
}

export interface SplitNode {
  id: string;
  round: number;
  group: number;
  size: number;
  parent: string | null;
  signature: Behavior[];
}

export interface Sample {
  id: string;
  source: string;
  repair: string;
}

export interface Pattern {
  group: number;
  size: number;
  rare: boolean;
  signature: Behavior[];
  members: string[];
  sample: Sample[];
  model?: string;
  // A few words naming likely_cause, for lists; older results have none.
  title?: string;
  likely_cause?: string;
  evidence_test?: string;
  confidence?: "high" | "medium" | "low";
  hint?: string;
  try_this?: string;
  question?: string;
  evidence_checked?: boolean;
  try_checked?: boolean;
  error?: string;
}

export interface Flag {
  id: string;
  source: string;
  inputs: number;
  examples: { call: string; expected: Behavior; observed: Behavior }[];
}

export interface BannedUse {
  id: string;
  correct: boolean;
  lines: number[]; // one-based
  source: string;
}

export interface Banned {
  names: string[];
  attempts: BannedUse[];
  // Attempts that mention a banned name without reaching the built-in.
  lookalikes: number;
}

export interface HintRating {
  group: number;
  size: number;
  rating: "correct" | "partly" | "wrong";
  note: string;
}

export interface RunTime {
  engine: number;
  patterns: number;
}

export interface Cost {
  usd: number;
  // No uncached run was measured; usd comes from the cached run's reply sizes.
  estimated: boolean;
  calls: Record<string, number>;
  seconds: RunTime | null;
  cachedSeconds: RunTime | null;
  prices: Record<string, { input: number; output: number }>;
  measured: string;
}

export interface Scores {
  precision: number;
  recall: number;
  f1: number;
  ari: number;
  mixed: number[];
  // Group ids for a single run; the mean count for M3, which averages seeds.
  resolved: number[] | number;
  f1_range?: [number, number];
}

export interface MethodResult {
  tests_added: number;
  groups: number;
  scores: Record<string, Scores>;
  k_matched_to?: string;
  f1_by_tests_added?: Record<string, number[]>;
  selected_from?: Partial<Record<Source, number>>;
  candidates?: Record<string, Record<string, number>>;
  stop_reason?: string;
}

export const METHODS = ["M1", "M2", "M3", "M4", "A1", "A2"] as const;
export type MethodId = (typeof METHODS)[number];

export type Evaluation = { question: number; labeled: Record<string, number> } & Partial<
  Record<MethodId, MethodResult>
>;

export interface QuestionData {
  question: number;
  // Set on results from run_class.py, which change with the class they came from.
  id?: string;
  title: string;
  description: string;
  function: string;
  reference: string;
  run: string;
  stopReason: string;
  model: string | null;
  counts: Counts;
  tests: TestCase[];
  added: AddedTest[];
  candidates: Record<string, Record<string, number>>;
  nodes: SplitNode[];
  patterns: Pattern[];
  flags: Flag[];
  banned: Banned | null;
  // Source of every grouped attempt, by id.
  sources: Record<string, string>;
  evaluation: Evaluation | null;
  hintRatings: HintRating[] | null;
  cost: Cost | null;
}
