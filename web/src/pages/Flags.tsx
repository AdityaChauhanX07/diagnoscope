import { useState } from "react";
import { Behavior, Warn } from "../components/Behavior";
import { Code } from "../components/Code";
import { plural } from "../format";
import type { Banned, BannedUse, Flag } from "../types";
import { useData } from "./QuestionLayout";

export function Flags() {
  const data = useData();
  const flagged = data.added.filter((t) => t.status === "flagged");

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">Question {data.question} · Flags</p>
        <h1>Correct attempts that disagree with the reference</h1>
        <p className="lede">
          These attempts passed every original test, so the course marked them correct. On inputs
          Diagnoscope generated, they return something the reference solution doesn't. Most are bugs
          the original tests never reached. Some may be fair readings of an ambiguous task. That
          call is yours.
        </p>
      </header>

      {data.flags.length === 0 ? (
        <p className="empty">Every correct attempt agrees with the reference on every input.</p>
      ) : (
        <>
          <div className="stats">
            <div className="stat">
              <div className="stat-label">Correct attempts flagged</div>
              <div className="stat-value">{data.flags.length}</div>
              <div className="stat-note">
                of {(data.counts.attempts - data.counts.buggy).toLocaleString()} marked correct
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Added tests they disagree on</div>
              <div className="stat-value">{flagged.length}</div>
              <div className="stat-note">of {plural(data.added.length, "test")} added</div>
            </div>
          </div>
          {data.flags.map((flag) => (
            <FlagCard key={flag.id} flag={flag} />
          ))}
        </>
      )}

      {data.banned && <BannedSection banned={data.banned} />}
    </div>
  );
}

function FlagCard({ flag }: { flag: Flag }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="card" aria-labelledby={`flag-${flag.id}`}>
      <div className="card-head">
        <h2 id={`flag-${flag.id}`} className="mono">
          {flag.id}
        </h2>
        <span className="badge warning">disagrees on {plural(flag.inputs, "validated input")}</span>
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Input</th>
              <th>Reference returns</th>
              <th>This attempt returns</th>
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
      <button className="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide the code" : "Show the code"}
      </button>
      {open && <Code source={flag.source} />}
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
          ? `${plural(banned.attempts.length, "attempt")} ${banned.attempts.length === 1 ? "calls" : "call"} one.`
          : "No attempt calls either."}{" "}
        This is read from the code, not from running it, so it stays separate from the groups.
      </p>
      {banned.attempts.map((use) => (
        <BannedCard key={use.id} use={use} />
      ))}
      <p className="muted small">
        {plural(banned.lookalikes, "more attempt")} only mention the names: as their own variable or
        helper, or in a comment. That is allowed, so they aren't counted, though a text search would
        have flagged them.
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
