import type { SplitNode } from "./types";

// Groups smaller than this are bundled into one block per parent, as in the
// engine's rare bucket.
export const RARE_BELOW = 3;

export interface Segment {
  key: string;
  round: number;
  // Position and width in attempts; the chart scales them to pixels.
  x: number;
  size: number;
  nodes: SplitNode[];
  rare: boolean;
  // The group was cut out of a larger one by this round's test.
  split: boolean;
}

const bySize = (a: SplitNode, b: SplitNode) => b.size - a.size || a.group - b.group;

function bundle(nodes: SplitNode[], round: number, x: number, parentKey: string): Segment {
  const size = nodes.reduce((sum, n) => sum + n.size, 0);
  return { key: `rare:${round}:${parentKey}`, round, x, size, nodes, rare: true, split: false };
}

function pack(
  nodes: SplitNode[],
  round: number,
  x: number,
  parentKey: string,
  split: boolean,
): Segment[] {
  const row: Segment[] = [];
  const small: SplitNode[] = [];
  for (const node of nodes) {
    if (node.size < RARE_BELOW) {
      small.push(node);
      continue;
    }
    row.push({ key: node.id, round, x, size: node.size, nodes: [node], rare: false, split });
    x += node.size;
  }
  if (small.length) row.push(bundle(small, round, x, parentKey));
  return row;
}

/** One row per round: the groups after that many added tests, each placed
 * inside the span of the group it came from. Adding a test only ever splits
 * groups, so every node in a later round has exactly one parent. */
export function layoutSplits(nodes: SplitNode[]): Segment[][] {
  const byRound = new Map<number, SplitNode[]>();
  const children = new Map<string, SplitNode[]>();
  for (const node of nodes) {
    byRound.set(node.round, [...(byRound.get(node.round) ?? []), node]);
    if (node.parent) children.set(node.parent, [...(children.get(node.parent) ?? []), node]);
  }
  const rounds = [...byRound.keys()].sort((a, b) => a - b);
  if (!rounds.length) return [];

  const rows = [pack(byRound.get(rounds[0])!.sort(bySize), rounds[0], 0, "root", false)];
  for (const round of rounds.slice(1)) {
    const row: Segment[] = [];
    for (const parent of rows[rows.length - 1]) {
      const kids = parent.nodes.flatMap((n) => children.get(n.id) ?? []).sort(bySize);
      if (parent.rare) row.push(bundle(kids, round, parent.x, parent.key));
      else row.push(...pack(kids, round, parent.x, parent.key, kids.length > 1));
    }
    rows.push(row);
  }
  return rows;
}
