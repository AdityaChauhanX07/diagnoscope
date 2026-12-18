import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Behavior, Check, Warn } from "../components/Behavior";
import { Code, RepairDiff } from "../components/Code";
import { useStored } from "../components/hooks";
import { plural } from "../format";
import type { Pattern, QuestionData } from "../types";
import { useData } from "./QuestionLayout";

type Draft = { text?: string; approved?: boolean };
type Drafts = Record<number, Draft>;
type Filter = "all" | "open" | "approved";

const NO_DRAFTS: Drafts = {};

const defaultMessage = (p: Pattern) => [p.hint, p.question].filter(Boolean).join("\n\n");

function csvField(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function exportCsv(data: QuestionData, approved: Pattern[], drafts: Drafts) {
  const lines = [["attempt_id", "group", "message"].join(",")];
  for (const p of approved) {
    const message = drafts[p.group]?.text ?? defaultMessage(p);
    for (const id of p.members) lines.push([id, p.group, message].map(csvField).join(","));
  }
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `q${data.question}-hints.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

export function Patterns() {
  const data = useData();
  const [drafts, setDrafts] = useStored(`drafts:q${data.question}`, NO_DRAFTS);
  const [filter, setFilter] = useState<Filter>("all");
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  const summarized = data.patterns.filter((p) => !p.rare && p.likely_cause);
  const unsummarized = data.patterns.filter((p) => !p.rare && !p.likely_cause);
  const rare = data.patterns.filter((p) => p.rare);
  const approved = summarized.filter((p) => drafts[p.group]?.approved);
  const shown = summarized.filter((p) => {
    const done = Boolean(drafts[p.group]?.approved);
    return filter === "all" || (filter === "approved") === done;
  });
  const update = (group: number, change: Draft) =>
    setDrafts({ ...drafts, [group]: { ...drafts[group], ...change } });

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">Question {data.question} · Error patterns</p>
        <h1>What each group of attempts gets wrong</h1>
        <p className="lede">
          For the largest groups, a model reads three attempts that are as different from each other
          as the group allows and drafts a likely cause and a hint. Each draft cites a test, and
          Diagnoscope checks that the test was actually run. Nothing reaches students until you
          approve it.
        </p>
      </header>

      <div className="toolbar sticky-bar">
        <div className="segmented" role="group" aria-label="Show">
          {(
            [
              ["all", `All ${summarized.length}`],
              ["open", "To review"],
              ["approved", `Approved ${approved.length}`],
            ] as const
          ).map(([value, label]) => (
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
        <span className="small muted">Drafts and approvals are kept in this browser only.</span>
        <button
          className="button primary push-right"
          disabled={!approved.length}
          onClick={() => exportCsv(data, approved, drafts)}
        >
          Export approved hints (CSV)
        </button>
      </div>

      {shown.map((p) => (
        <PatternCard
          key={p.group}
          pattern={p}
          data={data}
          draft={drafts[p.group] ?? {}}
          onChange={(change) => update(p.group, change)}
        />
      ))}
      {!shown.length && (
        <p className="empty">
          {filter === "approved" ? "No hints approved yet." : "Every hint has been reviewed."}
        </p>
      )}

      {unsummarized.length > 0 && (
        <section className="card" aria-labelledby="unsummarized">
          <div className="card-head">
            <div>
              <h2 id="unsummarized">Groups without a summary</h2>
              <p className="muted small">
                Only the {summarized.length} largest groups are summarized, to keep model calls few.
                Each of these {plural(unsummarized.length, "group")} still behaves the same on every
                test.
              </p>
            </div>
          </div>
          <GroupList patterns={unsummarized} data={data} />
        </section>
      )}

      {rare.length > 0 && (
        <section className="card" id="rare" aria-labelledby="rare-title">
          <div className="card-head">
            <div>
              <h2 id="rare-title">Rare bucket</h2>
              <p className="muted small">
                {plural(
                  rare.reduce((sum, p) => sum + p.size, 0),
                  "attempt",
                )}{" "}
                in {plural(rare.length, "group")} of one or two. Too small to generalize from, so
                they're worth reading one by one.
              </p>
            </div>
          </div>
          <details className="disclosure">
            <summary>Show the rare groups</summary>
            <GroupList patterns={rare} data={data} />
          </details>
        </section>
      )}
    </div>
  );
}

function PatternCard({
  pattern: p,
  data,
  draft,
  onChange,
}: {
  pattern: Pattern;
  data: QuestionData;
  draft: Draft;
  onChange: (change: Draft) => void;
}) {
  const [shownSample, setShownSample] = useState(0);
  const failed = p.signature.filter((b, i) => b !== data.tests[i].expected).length;
  const sample = p.sample[shownSample];
  const message = draft.text ?? defaultMessage(p);

  return (
    <article className="card pattern-card" id={`group-${p.group}`} aria-label={`Group ${p.group}`}>
      <div className="card-head">
        <div className="toolbar">
          <h2>Group {p.group}</h2>
          <span className="badge">{plural(p.size, "attempt")}</span>
          <span className="badge">
            fails {failed} of {p.signature.length} tests
          </span>
          {p.confidence && <span className="badge accent">{p.confidence} confidence</span>}
        </div>
        {draft.approved && (
          <span className="badge good">
            <Check /> approved
          </span>
        )}
      </div>

      <div className="pattern">
        <div className="pattern-side">
          <div>
            <p className="field-label">Likely cause</p>
            <p className="cause">{p.likely_cause}</p>
          </div>
          {p.evidence_test && (
            <div>
              <p className="field-label">Evidence</p>
              <div className="evidence">
                <span className="call">{p.evidence_test}</span>
                <Checked ok={p.evidence_checked} />
              </div>
              {p.evidence_checked && <EvidenceRow call={p.evidence_test} pattern={p} data={data} />}
            </div>
          )}
          {p.hint !== undefined && (
            <>
              <label className="field-label" htmlFor={`hint-${p.group}`}>
                Message to students (editable)
              </label>
              <textarea
                id={`hint-${p.group}`}
                className="textarea"
                value={message}
                onChange={(e) => onChange({ text: e.target.value })}
              />
              {p.try_this && (
                <div className="evidence small">
                  <span className="muted">Suggested input</span>
                  <span className="call">{p.try_this}</span>
                  <Checked ok={p.try_checked} />
                </div>
              )}
              <div className="toolbar">
                <button
                  className={`button ${draft.approved ? "" : "primary"}`}
                  onClick={() => onChange({ approved: !draft.approved })}
                >
                  {draft.approved ? "Withdraw approval" : "Approve"}
                </button>
                {draft.text !== undefined && (
                  <button className="button" onClick={() => onChange({ text: undefined })}>
                    Restore the draft
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="pattern-side">
          {p.sample.length > 0 ? (
            <>
              <div className="toolbar">
                <p className="field-label">Sample attempts</p>
                <div className="segmented" role="group" aria-label="Sample attempt">
                  {p.sample.map((s, i) => (
                    <button
                      key={s.id}
                      aria-pressed={i === shownSample}
                      onClick={() => setShownSample(i)}
                    >
                      {s.id.replace(/^wrong_\d+_/, "#")}
                    </button>
                  ))}
                </div>
              </div>
              <Code source={sample.source} />
              <details className="disclosure">
                <summary>What a repair tool changed</summary>
                <p className="small muted">
                  Lines the Refactory repair tool removed and added to make {sample.id} pass. Useful
                  for checking the cause above, not for showing students.
                </p>
                <RepairDiff diff={sample.repair} />
              </details>
            </>
          ) : (
            <p className="muted small">No sample: none of these attempts load.</p>
          )}
        </div>
      </div>
    </article>
  );
}

function Checked({ ok }: { ok?: boolean }) {
  return ok ? (
    <span className="badge good">
      <Check /> run on these attempts
    </span>
  ) : (
    <span className="badge warning">
      <Warn /> not one of the tests run
    </span>
  );
}

function EvidenceRow({
  call,
  pattern,
  data,
}: {
  call: string;
  pattern: Pattern;
  data: QuestionData;
}) {
  const i = data.tests.findIndex((t) => t.call === call);
  if (i < 0 || i >= pattern.signature.length) return null;
  return (
    <p className="small muted evidence-result">
      These attempts return <Behavior value={pattern.signature[i]} />, the reference returns{" "}
      <Behavior value={data.tests[i].expected} />.
    </p>
  );
}

function GroupList({ patterns, data }: { patterns: Pattern[]; data: QuestionData }) {
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>Group</th>
            <th className="num">Attempts</th>
            <th>First failing test</th>
            <th>Returns</th>
            <th>Attempts</th>
          </tr>
        </thead>
        <tbody>
          {patterns.map((p) => {
            const i = p.signature.findIndex((b, j) => b !== data.tests[j].expected);
            return (
              <tr key={p.group}>
                <td>{p.group}</td>
                <td className="num">{p.size}</td>
                <td className="call">{i >= 0 ? data.tests[i].call : "none"}</td>
                <td>{i >= 0 && <Behavior value={p.signature[i]} />}</td>
                <td className="mono small muted">
                  {p.members.slice(0, 4).join(", ")}
                  {p.members.length > 4 && ` and ${p.members.length - 4} more`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="small muted">
        <Link to={`/q/${data.question}`}>The split view</Link> shows where each group came from.
      </p>
    </div>
  );
}
