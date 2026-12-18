import { parseBehavior, plural, reprItems } from "../format";
import type { AddedTest, Behavior as BehaviorValue } from "../types";

export function Behavior({ value }: { value: BehaviorValue }) {
  const { kind, text } = parseBehavior(value);
  return <span className={`chip ${kind}`}>{text}</span>;
}

/** A list or tuple a program returned, with the items that differ from the
 * reference's at the same place marked. Anything else shows as it is. */
export function Diff({ value, against }: { value: BehaviorValue; against: BehaviorValue }) {
  const mine = parseBehavior(value);
  const theirs = parseBehavior(against);
  const items = mine.kind === "value" ? reprItems(mine.text) : null;
  const expected = theirs.kind === "value" ? reprItems(theirs.text) : null;
  if (!items || !expected) return <Behavior value={value} />;
  return (
    <span className="chip value diff">
      {mine.text[0]}
      {items.map((item, i) => (
        <span key={i}>
          {i > 0 && ", "}
          {item === expected[i] ? item : <mark>{item}</mark>}
        </span>
      ))}
      {mine.text[mine.text.length - 1]}
    </span>
  );
}

/** Whether a program's output matches the reference, with an icon so the
 * verdict never rests on color alone. */
export function Verdict({ match }: { match: boolean }) {
  return match ? (
    <span className="badge good">
      <Check /> matches
    </span>
  ) : (
    <span className="badge critical">
      <Cross /> differs
    </span>
  );
}

/** How an added test fared when run on the submissions filed as correct. */
export function TestStatus({ test }: { test: AddedTest }) {
  return test.status === "ok" ? (
    <span className="badge good">
      <Check /> all passing submissions agree
    </span>
  ) : (
    <span className="badge warning">
      <Warn /> {plural(test.disagree, "passing submission")} disagree
    </span>
  );
}

export const Check = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.5 6.5l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

export const Cross = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

export const Warn = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 1.5l5 9H1z" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M6 5v2.4M6 8.6v.4" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);
