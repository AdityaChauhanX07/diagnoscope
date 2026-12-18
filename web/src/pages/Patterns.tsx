import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import { Behavior, Check, Warn } from "../components/Behavior";
import { Code, RepairDiff } from "../components/Code";
import { useStored } from "../components/hooks";
import { plural } from "../format";
import { changedLines } from "../repair";
import type { Pattern, QuestionData } from "../types";
import { useData } from "./QuestionLayout";

// A teacher's edits to one group: their message, approval, and the pattern it
// was merged into, if any.
type Draft = { text?: string; approved?: boolean; into?: number };
type Drafts = Record<number, Draft>;
type Filter = "all" | "open" | "approved";

const NO_DRAFTS: Drafts = {};

const defaultMessage = (p: Pattern) => [p.hint, p.question].filter(Boolean).join("\n\n");

const short = (text = "", max = 70) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function csvField(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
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

  const byGroup = useMemo(() => new Map(data.patterns.map((p) => [p.group, p])), [data]);
  const mergedInto = (p: Pattern) => drafts[p.group]?.into;
  const parts = (p: Pattern) => data.patterns.filter((q) => mergedInto(q) === p.group);
  const patterns = data.patterns.filter((p) => !p.rare && p.likely_cause && !mergedInto(p));
  const unsummarized = data.patterns.filter((p) => !p.rare && !p.likely_cause);
  const rare = data.patterns.filter((p) => p.rare);
  const approved = patterns.filter((p) => drafts[p.group]?.approved);
  const shown = patterns.filter((p) => {
    const done = Boolean(drafts[p.group]?.approved);
    return filter === "all" || (filter === "approved") === done;
  });

  const update = (group: number, change: Draft) =>
    setDrafts({ ...drafts, [group]: { ...drafts[group], ...change } });

  // Groups already merged into the one being moved go with it.
  const merge = (group: number, into: number | undefined) => {
    const next = { ...drafts, [group]: { ...drafts[group], into } };
    for (const p of data.patterns) {
      if (into !== undefined && next[p.group]?.into === group) {
        next[p.group] = { ...next[p.group], into };
      }
    }
    setDrafts(next);
  };

  const exportCsv = () => {
    const lines = [["attempt_id", "pattern", "message"].join(",")];
    for (const p of approved) {
      const message = drafts[p.group]?.text ?? defaultMessage(p);
      for (const q of [p, ...parts(p)]) {
        for (const id of q.members) lines.push([id, p.group, message].map(csvField).join(","));
      }
    }
    download(`q${data.question}-hints.csv`, lines.join("\n") + "\n");
  };

  const mergeTargets = (exclude: number) =>
    patterns
      .filter((p) => p.group !== exclude)
      .map((p) => ({ group: p.group, cause: p.likely_cause }));

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">Question {data.question} · Error patterns</p>
        <h1>What each group of attempts gets wrong</h1>
        <p className="lede">
          Each card starts with the test that shows the problem and what the attempts return on it.
          Below that, a model's draft of the likely cause and a hint, written from three attempts
          that differ as much as the group allows. Merge groups that need the same hint, edit the
          message, and approve it. Nothing reaches students until you do.
        </p>
      </header>

      <div className="toolbar sticky-bar">
        <div className="segmented" role="group" aria-label="Show">
          {(
            [
              ["all", `All ${patterns.length}`],
              ["open", "To review"],
              ["approved", `Approved ${approved.length}`],
            ] as const
          ).map(([value, label]) => (
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
        <span className="small muted">Saved in this browser only.</span>
        <button
          className="button primary push-right"
          disabled={!approved.length}
          onClick={exportCsv}
        >
          Export approved hints (CSV)
        </button>
      </div>

      {shown.map((p) => (
        <PatternCard
          key={p.group}
          pattern={p}
          parts={parts(p)}
          data={data}
          draft={drafts[p.group] ?? {}}
          targets={mergeTargets(p.group)}
          onChange={(change) => update(p.group, change)}
          onMerge={(into) => merge(p.group, into)}
          onSplit={(group) => merge(group, undefined)}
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
                Only the largest groups are summarized, to keep model calls few. Each of these{" "}
                {plural(unsummarized.length, "group")} still behaves the same on every test. Add one
                to a pattern above when the same hint fits.
              </p>
            </div>
          </div>
          <GroupList
            patterns={unsummarized}
            data={data}
            drafts={drafts}
            byGroup={byGroup}
            targets={mergeTargets(-1)}
            onMerge={merge}
          />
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
            <GroupList
              patterns={rare}
              data={data}
              drafts={drafts}
              byGroup={byGroup}
              targets={mergeTargets(-1)}
              onMerge={merge}
            />
          </details>
        </section>
      )}
    </div>
  );
}

type Target = { group: number; cause?: string };

function PatternCard({
  pattern: p,
  parts,
  data,
  draft,
  targets,
  onChange,
  onMerge,
  onSplit,
}: {
  pattern: Pattern;
  parts: Pattern[];
  data: QuestionData;
  draft: Draft;
  targets: Target[];
  onChange: (change: Draft) => void;
  onMerge: (into: number) => void;
  onSplit: (group: number) => void;
}) {
  const [shownSample, setShownSample] = useState(0);
  const failed = p.signature.filter((b, i) => b !== data.tests[i].expected).length;
  const sample = p.sample[shownSample];
  const changed = useMemo(
    () => (sample ? changedLines(sample.source, sample.repair) : undefined),
    [sample],
  );
  const message = draft.text ?? defaultMessage(p);
  const size = p.size + parts.reduce((sum, q) => sum + q.size, 0);

  return (
    <article className="card pattern-card" id={`group-${p.group}`} aria-label={`Group ${p.group}`}>
      <div className="card-head">
        <div className="toolbar">
          <h2>Group {p.group}</h2>
          <span className="badge">{plural(size, "attempt")}</span>
          <span className="badge">
            fails {failed} of {p.signature.length} tests
          </span>
        </div>
        {draft.approved && (
          <span className="badge good">
            <Check /> approved
          </span>
        )}
      </div>

      {parts.length > 0 && (
        <div className="merged">
          <span className="small muted">Merged in:</span>
          {parts.map((q) => (
            <span key={q.group} className="merged-part">
              Group {q.group} · {plural(q.size, "attempt")}
              <button className="link-button" onClick={() => onSplit(q.group)}>
                split out
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="pattern">
        <div className="pattern-side">
          {p.evidence_test && (
            <div className="evidence-block">
              <p className="field-label">Evidence</p>
              <div className="evidence">
                <span className="call">{p.evidence_test}</span>
                <Checked ok={p.evidence_checked} />
              </div>
              {p.evidence_checked && <EvidenceRow call={p.evidence_test} pattern={p} data={data} />}
            </div>
          )}
          <div>
            <p className="field-label">
              Likely cause{p.model && <span className="muted"> · drafted by {p.model}</span>}
              {p.confidence && <span className="muted">, {p.confidence} confidence</span>}
            </p>
            <p className="cause">{p.likely_cause}</p>
          </div>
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
                {targets.length > 0 && (
                  <MergeSelect
                    label={`Merge group ${p.group} into another pattern`}
                    targets={targets}
                    onMerge={onMerge}
                  />
                )}
              </div>
            </>
          )}
        </div>

        <div className="pattern-side">
          {sample ? (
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
              <Code
                source={sample.source}
                marked={changed && { lines: changed, label: "changed by the repair" }}
              />
              {changed && changed.size > 0 && (
                <p className="small muted legend">
                  <span>
                    <i className="swatch changed-swatch" /> Lines Refactory's repair tool changed to
                    make {sample.id} pass
                  </span>
                </p>
              )}
              <details className="disclosure">
                <summary>Show the full repair</summary>
                <p className="small muted">
                  For checking the cause above, not for showing students.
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

function MergeSelect({
  label,
  targets,
  onMerge,
}: {
  label: string;
  targets: Target[];
  onMerge: (into: number) => void;
}) {
  return (
    <select
      className="select merge-select"
      aria-label={label}
      value=""
      onChange={(e) => onMerge(Number(e.target.value))}
    >
      <option value="" disabled>
        Merge into…
      </option>
      {targets.map((t) => (
        <option key={t.group} value={t.group}>
          Group {t.group}: {short(t.cause)}
        </option>
      ))}
    </select>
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

function GroupList({
  patterns,
  data,
  drafts,
  byGroup,
  targets,
  onMerge,
}: {
  patterns: Pattern[];
  data: QuestionData;
  drafts: Drafts;
  byGroup: Map<number, Pattern>;
  targets: Target[];
  onMerge: (group: number, into: number | undefined) => void;
}) {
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
            {targets.length > 0 && <th>Pattern</th>}
          </tr>
        </thead>
        <tbody>
          {patterns.map((p) => {
            const i = p.signature.findIndex((b, j) => b !== data.tests[j].expected);
            const into = drafts[p.group]?.into;
            return (
              <tr key={p.group}>
                <td>{p.group}</td>
                <td className="num">{p.size}</td>
                <td className="call">{data.tests[i]?.call}</td>
                <td>{i >= 0 && <Behavior value={p.signature[i]} />}</td>
                <td className="mono small muted">
                  {p.members.slice(0, 4).join(", ")}
                  {p.members.length > 4 && ` and ${p.members.length - 4} more`}
                </td>
                {targets.length > 0 && (
                  <td>
                    {into !== undefined && byGroup.has(into) ? (
                      <span className="small">
                        <a href={`#group-${into}`}>Group {into}</a>{" "}
                        <button className="link-button" onClick={() => onMerge(p.group, undefined)}>
                          split out
                        </button>
                      </span>
                    ) : (
                      <MergeSelect
                        label={`Add group ${p.group} to a pattern`}
                        targets={targets}
                        onMerge={(t) => onMerge(p.group, t)}
                      />
                    )}
                  </td>
                )}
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
