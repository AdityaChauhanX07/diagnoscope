import type { Pattern, QuestionData, SplitNode } from "./types";

/** The final group of every attempt. */
export function finalGroups(data: QuestionData): Map<string, Pattern> {
  const byId = new Map<string, Pattern>();
  for (const p of data.patterns) for (const id of p.members) byId.set(id, p);
  return byId;
}

/** Attempts in a node of the split tree: the members of its final descendants. */
export function nodeMembers(data: QuestionData, node: SplitNode): string[] {
  const last = Math.max(...data.nodes.map((n) => n.round));
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const finals = new Map(data.patterns.map((p) => [`${last}:${p.group}`, p]));
  const members: string[] = [];
  for (const [id, pattern] of finals) {
    let n = byId.get(id);
    while (n && n.round > node.round) n = n.parent ? byId.get(n.parent) : undefined;
    if (n?.id === node.id) members.push(...pattern.members);
  }
  return members.sort();
}

export interface Pair {
  a: string;
  b: string;
  round: number;
}

const returnsValue = (node: SplitNode) => {
  const out = node.signature.at(-1)!;
  return out.startsWith("V:") && out !== "V:None";
};

/** Pairs of attempts that behaved the same until an added test split them,
 * most telling first: both sides return a real value on the splitting test,
 * so the difference is in what the code computes rather than whether it
 * crashes, and larger groups come before smaller ones. */
export function splitPairs(data: QuestionData): Pair[] {
  const scored: (Pair & { score: number })[] = [];
  for (const parent of data.nodes) {
    const children = data.nodes
      .filter((n) => n.parent === parent.id)
      .sort((x, y) => y.size - x.size);
    if (children.length < 2) continue;
    const valued = children.filter(returnsValue);
    const [x, y] = valued.length >= 2 ? valued : children;
    const a = nodeMembers(data, x)[0];
    const b = nodeMembers(data, y)[0];
    const bonus = valued.length >= 2 ? 1000 : 0;
    scored.push({ a, b, round: x.round, score: bonus + x.size + y.size });
  }
  return scored.sort((p, q) => q.score - p.score);
}
