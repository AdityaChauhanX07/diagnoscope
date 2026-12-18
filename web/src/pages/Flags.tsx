import { useMemo, useState } from "react";
import { Behavior, Warn } from "../components/Behavior";
import { Code } from "../components/Code";
import { plural } from "../format";
import { assignmentLabel } from "../paths";
import type { Banned, BannedUse, Flag } from "../types";
import { useData } from "./QuestionLayout";

export function Flags() {
  const data = useData();
  const flagged = data.added.filter((t) => t.status === "flagged");
  // Submissions that answer every checked input alike are read as one case.
  const cases = useMemo(() => {
    const byAnswers = new Map<string, Flag[]>();
    for (const flag of data.flags) {
      const key = JSON.stringify([flag.inputs, flag.examples]);
      byAnswers.set(key, [...(byAnswers.get(key) ?? []), flag]);
    }
    return [...byAnswers.values()];
  }, [data.flags]);

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">{assignmentLabel(data.question)} · Needs a look</p>
        <h1>Passing submissions that may still be wrong</h1>
        <p className="lede">
          These submissions pass every test the course ran, so they were marked correct. On inputs
          Diagnoscope generated and checked against the reference, they return something else. Most
          are bugs the course's tests never reached; a few may be fair readings of an ambiguous
          task. Which is which is your call.
        </p>
      </header>

      {data.flags.length === 0 ? (
        <p className="empty">Every passing submission agrees with the reference on every input.</p>
      ) : (
        <>
          <div className="stats">
            <div className="stat">
              <div className="stat-label">Passing submissions flagged</div>
              <div className="stat-value">{data.flags.length}</div>
              <div className="stat-note">
                of {(data.counts.attempts - data.counts.buggy).toLocaleString()} marked correct
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Added tests they fail</div>
              <div className="stat-value">{flagged.length}</div>
              <div className="stat-note">of {plural(data.added.length, "test")} added</div>
            </div>
          </div>
          {cases.map((flags) => (
            <FlagCase key={flags[0].id} flags={flags} />
          ))}
        </>
      )}

      {data.banned && <BannedSection banned={data.banned} />}
    </div>
  );
}

function FlagCase({ flags }: { flags: Flag[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [flag] = flags;
  const shown = flags.find((f) => f.id === open);
  return (
    <article className="card" aria-labelledby={`flag-${flag.id}`}>
      <div className="card-head">
        {flags.length === 1 ? (
          <h2 id={`flag-${flag.id}`} className="mono">
            {flag.id}
          </h2>
        ) : (
          <h2 id={`flag-${flag.id}`}>{plural(flags.length, "submission")} with the same answers</h2>
        )}
        <span className="badge warning">
          <Warn /> differ from the reference on {plural(flag.inputs, "checked input")}
        </span>
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Input</th>
              <th>Reference returns</th>
              <th>{flags.length === 1 ? "This submission returns" : "These submissions return"}</th>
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
                  <Behavior value={ex.observed} />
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
            className="button small-button mono"
            aria-pressed={open === f.id}
            onClick={() => setOpen(open === f.id ? null : f.id)}
          >
            {f.id}
          </button>
        ))}
      </div>
      {shown && <Code source={shown.source} />}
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
