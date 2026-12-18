import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Behavior, Check, Warn } from "../components/Behavior";
import { Code } from "../components/Code";
import { headline, plural, truncate } from "../format";
import { assignmentLabel, paths } from "../paths";
import { groupSize, useReview, type Drafts } from "../review";
import type { Pattern, QuestionData } from "../types";
import { useData } from "./QuestionLayout";

type Filter = "all" | "open" | "approved";

export function Mistakes() {
  const data = useData();
  const review = useReview(data);
  const [filter, setFilter] = useState<Filter>("all");
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  const { counts } = data;
  const total = review.mistakes.length;
  const done = review.approved.length;
  const isApproved = (p: Pattern) => Boolean(review.drafts[p.group]?.approved);
  const shown = review.mistakes.filter(
    (p) => filter === "all" || (filter === "approved") === isApproved(p),
  );
  const targets = review.mistakes.map((p) => ({ group: p.group, cause: p.likely_cause }));
  const sizes = review.smaller.map((p) => p.size);
  const drafted = total > 0;
  const covered = review.mistakes.reduce((sum, p) => sum + p.size + groupSize(review.parts(p)), 0);

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">
          {assignmentLabel(data.question)} · <span className="mono">{data.function}()</span>
        </p>
        <h1>{data.title}</h1>
        {drafted ? (
          <p className="lede">
            {counts.grouped.toLocaleString()} submissions fail the course's{" "}
            {plural(counts.originalTests, "test")}. Diagnoscope found {plural(total, "mistake")}{" "}
            shared by enough students to answer with one message. Each comes with a test that proves
            it and a drafted message; nothing reaches students until you approve it.
          </p>
        ) : (
          <p className="lede">
            {counts.grouped.toLocaleString()} submissions fail the course's{" "}
            {plural(counts.originalTests, "test")}. Diagnoscope sorted them into{" "}
            {plural(counts.finalGroups, "group")} that fail in exactly the same way.{" "}
            {data.model
              ? "No group got a drafted message on this run."
              : "This run didn't use a model, so no group has a drafted cause or message."}
          </p>
        )}
        <details className="disclosure">
          <summary>The task and its reference solution</summary>
          <div className="task">
            <p className="small">{data.description}</p>
            <Code source={data.reference} />
          </div>
        </details>
      </header>

      <dl className="summary-strip">
        <div>
          <dt>Failing submissions</dt>
          <dd>{counts.grouped.toLocaleString()}</dd>
        </div>
        <div>
          <dt>{drafted ? "Mistakes to review" : "Groups"}</dt>
          <dd>{drafted ? total : counts.finalGroups}</dd>
        </div>
        {drafted && (
          <div>
            <dt>Covered by these mistakes</dt>
            <dd>
              {covered}
              <span className="unit">{Math.round((100 * covered) / counts.grouped)}%</span>
            </dd>
          </div>
        )}
        {drafted && (
          <div>
            <dt>Messages approved</dt>
            <dd>
              {done}
              <span className="unit">of {total}</span>
            </dd>
          </div>
        )}
      </dl>

      {drafted && (
        <>
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="Show">
              {(
                [
                  ["all", `All ${total}`],
                  ["open", `To review ${total - done}`],
                  ["approved", `Approved ${done}`],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="small muted push-right">Largest first</span>
          </div>

          {shown.length > 0 ? (
            <ol className="mistake-list">
              {shown.map((p) => (
                <MistakeRow
                  key={p.group}
                  pattern={p}
                  data={data}
                  approved={isApproved(p)}
                  size={p.size + groupSize(review.parts(p))}
                />
              ))}
            </ol>
          ) : (
            <p className="empty">
              {filter === "approved"
                ? "No messages approved yet."
                : "Every mistake has been reviewed."}
            </p>
          )}
        </>
      )}

      {review.smaller.length > 0 && (
        <section className="card" aria-labelledby="smaller">
          <div className="card-head">
            <div>
              <h2 id="smaller">{drafted ? "Smaller groups" : "Groups"}</h2>
              <p className="muted small">
                {plural(groupSize(review.smaller), "submission")} in{" "}
                {plural(review.smaller.length, "group")} of {Math.min(...sizes)} to{" "}
                {Math.max(...sizes)}. Each group fails in exactly the same way
                {drafted
                  ? ", but only the larger ones get a drafted message, to keep model calls few. Add a group to a mistake above when the same message fits."
                  : "."}
              </p>
            </div>
          </div>
          <details className="disclosure" open={!drafted}>
            <summary>Show the {drafted ? "smaller groups" : "groups"}</summary>
            <GroupList
              patterns={review.smaller}
              data={data}
              drafts={review.drafts}
              targets={targets}
              onMerge={review.merge}
            />
          </details>
        </section>
      )}

      {review.rare.length > 0 && (
        <section className="card" id="rare" aria-labelledby="rare-title">
          <div className="card-head">
            <div>
              <h2 id="rare-title">One-off submissions</h2>
              <p className="muted small">
                {plural(groupSize(review.rare), "submission")} in{" "}
                {plural(review.rare.length, "group")} of one or two. Too few to generalize from, so
                they're worth reading one by one.
              </p>
            </div>
          </div>
          <details className="disclosure">
            <summary>Show the one-off submissions</summary>
            <GroupList
              patterns={review.rare}
              data={data}
              drafts={review.drafts}
              targets={targets}
              onMerge={review.merge}
            />
          </details>
        </section>
      )}
    </div>
  );
}

function MistakeRow({
  pattern: p,
  data,
  approved,
  size,
}: {
  pattern: Pattern;
  data: QuestionData;
  approved: boolean;
  size: number;
}) {
  const i = data.tests.findIndex((t) => t.call === p.evidence_test);
  const proven = p.evidence_checked && i >= 0 && i < p.signature.length;
  return (
    <li>
      <Link
        to={paths.mistake(data.question, p.group)}
        className={`mistake-row ${approved ? "approved" : ""}`}
      >
        <span className="mistake-size">
          <strong>{size}</strong>
          <span className="small muted">{size === 1 ? "submission" : "submissions"}</span>
          <span className="share" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (100 * size) / data.counts.grouped)}%` }} />
          </span>
        </span>
        <span className="mistake-main">
          <span className="mistake-cause">{headline(p.likely_cause)}</span>
          {proven ? (
            <span className="mistake-proof small">
              <span className="call">{p.evidence_test}</span>
              <span className="muted">returns</span> <Behavior value={p.signature[i]} />
              <span className="muted">instead of</span> <Behavior value={data.tests[i].expected} />
            </span>
          ) : (
            <span className="mistake-proof small muted">
              <Warn /> The drafted proof wasn't one of the tests run
            </span>
          )}
        </span>
        <span className="mistake-end">
          <span className={`status ${approved ? "done" : ""}`}>
            {approved ? (
              <>
                <Check /> Approved
              </>
            ) : (
              "To review"
            )}
          </span>
          <svg className="chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </span>
      </Link>
    </li>
  );
}

type Target = { group: number; cause?: string };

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
        Add to a mistake…
      </option>
      {targets.map((t) => (
        <option key={t.group} value={t.group}>
          {truncate(headline(t.cause))}
        </option>
      ))}
    </select>
  );
}

function GroupList({
  patterns,
  data,
  drafts,
  targets,
  onMerge,
}: {
  patterns: Pattern[];
  data: QuestionData;
  drafts: Drafts;
  targets: Target[];
  onMerge: (group: number, into: number | undefined) => void;
}) {
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th className="num">Size</th>
            <th>First failing test</th>
            <th>Returns</th>
            <th>Submissions</th>
            {targets.length > 0 && <th>Message</th>}
          </tr>
        </thead>
        <tbody>
          {patterns.map((p) => {
            const i = p.signature.findIndex((b, j) => b !== data.tests[j].expected);
            const into = drafts[p.group]?.into;
            return (
              <tr key={p.group}>
                <td className="num">{p.size}</td>
                <td className="call">{data.tests[i]?.call}</td>
                <td>{i >= 0 && <Behavior value={p.signature[i]} />}</td>
                <td className="mono small muted">
                  {p.members.slice(0, 4).join(", ")}
                  {p.members.length > 4 && ` and ${p.members.length - 4} more`}
                </td>
                {targets.length > 0 && (
                  <td>
                    {into !== undefined ? (
                      <span className="small">
                        <Link to={paths.mistake(data.question, into)}>Added to a mistake</Link>{" "}
                        <button className="link-button" onClick={() => onMerge(p.group, undefined)}>
                          take out
                        </button>
                      </span>
                    ) : (
                      <MergeSelect
                        label={`Add group ${p.group} to a mistake`}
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
    </div>
  );
}
