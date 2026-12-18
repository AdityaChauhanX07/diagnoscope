import { describe, expect, test } from "vitest";
import { parseBehavior } from "./format";
import { layoutSplits } from "./layout";
import type { SplitNode } from "./types";

const node = (round: number, group: number, size: number, parent: string | null): SplitNode => ({
  id: `${round}:${group}`,
  round,
  group,
  size,
  parent,
  signature: [],
});

// Round 0: groups of 10, 4, 1 and 1. The test in round 1 splits the first
// one into 6, 3 and 1, and leaves the rest whole.
const NODES = [
  node(0, 0, 10, null),
  node(0, 1, 4, null),
  node(0, 2, 1, null),
  node(0, 3, 1, null),
  node(1, 0, 6, "0:0"),
  node(1, 1, 4, "0:1"),
  node(1, 2, 3, "0:0"),
  node(1, 3, 1, "0:0"),
  node(1, 4, 1, "0:2"),
  node(1, 5, 1, "0:3"),
];

describe("layoutSplits", () => {
  const [before, after] = layoutSplits(NODES);

  test("bundles groups under three attempts", () => {
    expect(before.map((s) => [s.size, s.rare])).toEqual([
      [10, false],
      [4, false],
      [2, true],
    ]);
  });

  test("places each group inside the one it came from", () => {
    for (const seg of after) {
      const parent = before.find((p) => p.x <= seg.x && seg.x + seg.size <= p.x + p.size);
      expect(parent).toBeDefined();
    }
    expect(after.map((s) => [s.x, s.size])).toEqual([
      [0, 6],
      [6, 3],
      [9, 1],
      [10, 4],
      [14, 2],
    ]);
  });

  test("marks only the parts of a split group as split", () => {
    expect(after.map((s) => s.split)).toEqual([true, true, false, false, false]);
  });

  test("keeps every row the same total width", () => {
    const total = (row: { size: number }[]) => row.reduce((sum, s) => sum + s.size, 0);
    expect(total(after)).toBe(total(before));
  });
});

describe("parseBehavior", () => {
  test("reads each behavior kind", () => {
    expect(parseBehavior("V:[1, 2]")).toEqual({ kind: "value", text: "[1, 2]" });
    expect(parseBehavior("E:TypeError")).toEqual({ kind: "error", text: "TypeError" });
    expect(parseBehavior("TIMEOUT").kind).toBe("timeout");
    expect(parseBehavior("LOADERR").kind).toBe("load");
  });
});
