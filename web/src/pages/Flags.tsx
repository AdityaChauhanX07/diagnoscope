import { useState } from "react";
import { Behavior } from "../components/Behavior";
import { Code } from "../components/Code";
import { plural } from "../format";
import type { Flag } from "../types";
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
