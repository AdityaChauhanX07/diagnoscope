// Refactory stores programs re-printed with a space between tokens and extra
// parentheses, e.g. "if ( lst [ i ] != new_lst ) :". Dropping whitespace and
// parentheses makes those lines comparable with the student's own text.
const normalize = (line: string) => line.replace(/[\s()]/g, "");

/** Indexes of the lines in source that a repair diff removed or rewrote. */
export function changedLines(source: string, diff: string): Set<number> {
  const removed = new Set(
    diff
      .split("\n")
      .filter((l) => l.startsWith("-"))
      .map((l) => normalize(l.slice(1)))
      .filter(Boolean),
  );
  const changed = new Set<number>();
  source.split("\n").forEach((line, i) => {
    if (removed.has(normalize(line))) changed.add(i);
  });
  return changed;
}
