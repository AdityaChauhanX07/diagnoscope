import { useMemo, useState } from "react";
import { Behavior, Check, Diff, Warn } from "../components/Behavior";
import { Code } from "../components/Code";
import { useStored } from "../components/hooks";
import { plural } from "../format";
import { assignmentLabel } from "../paths";
import { reviewKey } from "../review";
import type { Banned, BannedUse, Flag } from "../types";
import { useData } from "./QuestionLayout";

type Verdict = "bug" | "valid" | "ambiguous" | "later";
type Resolution = { verdict?: Verdict; note?: string };
type Show = "open" | "all" | "resolved";

const VERDICTS: [Verdict, string][] = [
  ["bug", "It's a bug"],
  ["valid", "Valid reading of the task"],
  ["ambiguous", "The task is ambiguous"],
  ["later", "Look later"],
];
const NONE: Record<string, Resolution> = {};

export function Flags() {
  const data = useData();
  const [resolved, setResolved] = useStored(`flags:${reviewKey(data)}`, NONE);
  const [show, setShow] = useState<Show>("open");
  // Submissions that answer every checked input alike are read as one case.
  const cases = useMemo(() => {
    const byAnswers = new Map<string, Flag[]>();
    for (const flag of data.flags) {
      const key = JSON.stringify([flag.inputs, flag.examples]);
      byAnswers.set(key, [...(byAnswers.get(key) ?? []), flag]);
    }
    return [...byAnswers.values()];
  }, [data.flags]);

  const decided = (flags: Flag[]) => {
    const verdict = resolved[flags[0].id]?.verdict;
    return verdict !== undefined && verdict !== "later";
  };
  const done = cases.filter(decided).length;
  const bugs = cases
    .filter((c) => resolved[c[0].id]?.verdict === "bug")
    .reduce((sum, c) => sum + c.length, 0);
  const shown = cases.filter((c) => show === "all" || (show === "resolved") === decided(c));
  const resolve = (id: string, change: Resolution) =>
    setResolved({ ...resolved, [id]: { ...resolved[id], ...change } });

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">{assignmentLabel(data.question)} · Flagged submissions</p>
        <h1>Passing submissions that may still be wrong</h1>
        <p className="lede">
          These pass every test the course ran, so they were marked correct, yet they disagree with
          the reference on inputs Diagnoscope checked. Most are bugs the course's tests never
          reached; some may be fair readings of an unclear task. Decide each one.
        </p>
        <details className="disclosure">
          <summary>How a passing submission gets flagged</summary>
          <p className="small muted explain-box">
            Diagnoscope runs every input it generates on the reference solution, keeps those the
            reference handles and the task's input rules allow, and runs them on the passing
            submissions too. A submission is flagged when it answers any of them differently, not
            only the {plural(data.added.length, "test")} kept as added tests, which is why a flagged
            submission can pass every added test.
          </p>
        </details>
      </header>

      {data.flags.length === 0 ? (
        <p className="empty">Every passing submission agrees with the reference on every input.</p>
      ) : (
        <>
          <dl className="summary-strip">
            <div>
              <dt>Passing submissions flagged</dt>
              <dd>
                {data.flags.length}
                <span className="unit">
                  of {(data.counts.attempts - data.counts.buggy).toLocaleString()}
                </span>
              </dd>
            </div>
            <div>
              <dt>Cases decided</dt>
              <dd>
                {done}
                <span className="unit">of {cases.length}</span>
              </dd>
            </div>
            <div>
              <dt>Confirmed bugs</dt>
              <dd>{bugs}</dd>
            </div>
          </dl>
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="Show">
              {(
                [
                  ["open", `To decide ${cases.length - done}`],
                  ["resolved", `Decided ${done}`],
                  ["all", `All ${cases.length}`],
                ] as const
              ).map(([value, label]) => (
                <button key={value} aria-pressed={show === value} onClick={() => setShow(value)}>
                  {label}
                </button>
              ))}
            </div>
            <span className="small muted push-right">
              <mark className="diff-key">Marked</mark> items differ from the reference's.
            </span>
          </div>
          {shown.length ? (
            shown.map((flags) => (
              <FlagCase
                key={flags[0].id}
                flags={flags}
                resolution={resolved[flags[0].id] ?? {}}
                onResolve={(change) => resolve(flags[0].id, change)}
              />
            ))
          ) : (
            <p className="empty">
              {show === "open"
                ? "Every case has a decision."
                : "No decisions yet. Mark each case as a bug, a valid reading or an ambiguous task."}
            </p>
          )}
        </>
      )}

      {data.banned && <BannedSection banned={data.banned} />}
    </div>
  );
}

function FlagCase({
  flags,
  resolution,
  onResolve,
}: {
  flags: Flag[];
  resolution: Resolution;
  onResolve: (change: Resolution) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [flag] = flags;
  const one = flags.length === 1;
  const shown = flags.find((f) => f.id === open);
  return (
    <article className="card flag-case" aria-labelledby={`flag-${flag.id}`}>
      <div className="card-head">
        {one ? (
          <h2 id={`flag-${flag.id}`} className="mono">
            {flag.id}
          </h2>
        ) : (
          <h2 id={`flag-${flag.id}`}>{plural(flags.length, "submission")} with the same answers</h2>
        )}
        <span className="badge warning">
          <Warn /> {one ? "differs" : "differ"} from the reference on{" "}
          {plural(flag.inputs, "checked input")}
        </span>
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Input</th>
              <th>Reference returns</th>
              <th>{one ? "This submission returns" : "These submissions return"}</th>
            </tr>
          </thead>
          <tbody>
            {flag.examples.map((ex) => (
              <tr key={ex.call}>
                <td className="call">{ex.call}</td>
                <td>
                  <Behavior value={ex.expected} />
                </td>
                <td>
                  <Diff value={ex.observed} against={ex.expected} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="toolbar flag-ids">
        <span className="small muted">Read the code:</span>
        {flags.map((f) => (
          <button
            key={f.id}
            className="button small mono"
            aria-pressed={open === f.id}
            onClick={() => setOpen(open === f.id ? null : f.id)}
          >
            {f.id}
          </button>
        ))}
      </div>
      {shown && <Code source={shown.source} />}
      <div className="resolve">
        <div className="toolbar" role="group" aria-label="Decision">
          {VERDICTS.map(([verdict, label]) => (
            <button
              key={verdict}
              className={`button small ${resolution.verdict === verdict ? "chosen" : ""}`}
              aria-pressed={resolution.verdict === verdict}
              onClick={() =>
                onResolve({ verdict: resolution.verdict === verdict ? undefined : verdict })
              }
            >
              {resolution.verdict === verdict && <Check />} {label}
            </button>
          ))}
        </div>
        {resolution.verdict && (
          <input
            className="input"
            aria-label="Note"
            placeholder="Add a note for yourself (optional)"
            value={resolution.note ?? ""}
            onChange={(e) => onResolve({ note: e.target.value })}
          />
        )}
      </div>
    </article>
  );
}

function BannedSection({ banned }: { banned: Banned }) {
  const names = banned.names.map((name, i) => (
    <span key={name}>
      {i > 0 && (i === banned.names.length - 1 ? " and " : ", ")}
      <code>{name}</code>
    </span>
  ));
  return (
    <section className="grid banned" aria-labelledby="banned">
      <h2 id="banned">Built-ins the task forbids</h2>
      <p className="lede">
        The task bans {names}, but allows any sorting algorithm.{" "}
        {banned.attempts.length
          ? `${plural(banned.attempts.length, "submission")} ${banned.attempts.length === 1 ? "calls" : "call"} one.`
          : "No submission calls either."}{" "}
        This is read from the code, not from running it, so it stays separate from the groups.
      </p>
      {banned.attempts.map((use) => (
        <BannedCard key={use.id} use={use} />
      ))}
      <p className="muted small">
        {plural(banned.lookalikes, "more submission")} only mention the names: as their own variable
        or helper, or in a comment. That is allowed, so they aren't counted, though a text search
        would have flagged them.
      </p>
    </section>
  );
}

function BannedCard({ use }: { use: BannedUse }) {
  const [open, setOpen] = useState(false);
  const lines = use.source.split("\n");
  return (
    <article className="card" aria-labelledby={`banned-${use.id}`}>
      <div className="card-head">
        <h3 id={`banned-${use.id}`} className="mono">
          {use.id}
        </h3>
        {use.correct ? (
          <span className="badge warning">
            <Warn /> marked correct by the course
          </span>
        ) : (
          <span className="badge">marked wrong by the course</span>
        )}
      </div>
      <ul className="banned-lines">
        {use.lines.map((n) => (
          <li key={n}>
            <span className="muted">line {n}</span> <code>{lines[n - 1].trim()}</code>
          </li>
        ))}
      </ul>
      <button className="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide the code" : "Show the code"}
      </button>
      {open && (
        <Code
          source={use.source}
          marked={{
            lines: new Set(use.lines.map((n) => n - 1)),
            label: "uses a forbidden built-in",
          }}
        />
      )}
    </article>
  );
}
