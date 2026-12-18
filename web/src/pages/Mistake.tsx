import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { Behavior, Check, Warn } from "../components/Behavior";
import { Code, RepairDiff } from "../components/Code";
import { headline, plural, truncate } from "../format";
import { paths } from "../paths";
import { changedLines } from "../repair";
import { groupSize, useReview } from "../review";
import type { Pattern, QuestionData } from "../types";
import { useData } from "./QuestionLayout";

export function Mistake() {
  const data = useData();
  const review = useReview(data);
  const group = Number(useParams().group);
  const p = data.patterns.find((q) => q.group === group);
  const q = data.question;

  if (!p?.likely_cause) {
    return (
      <div className="page">
        <div className="empty">
          <h2>No drafted message for group {group}</h2>
          <p className="muted">
            <Link to={paths.mistakes(q)}>Back to the mistakes</Link>
          </p>
        </div>
      </div>
    );
  }

  const into = review.drafts[group]?.into;
  if (into !== undefined) {
    return (
      <div className="page">
        <div className="empty">
          <h2>Merged into another mistake</h2>
          <p className="muted">
            These {plural(p.size, "submission")} now get the message of{" "}
            <Link to={paths.mistake(q, into)}>the mistake they were merged into</Link>.{" "}
            <button className="link-button" onClick={() => review.merge(group, undefined)}>
              Split them back out
            </button>
          </p>
        </div>
      </div>
    );
  }

  const index = review.mistakes.indexOf(p);
  const prev = review.mistakes[index - 1];
  const next = review.mistakes[index + 1];
  const parts = review.parts(p);
  const size = p.size + groupSize(parts);
  const failed = p.signature.filter((b, i) => b !== data.tests[i].expected).length;
  const draft = review.drafts[group] ?? {};
  const targets = review.mistakes.filter((m) => m !== p);

  return (
    <div className="page">
      <nav className="mistake-nav" aria-label="Mistakes">
        <span className="crumbs small">
          <Link to={paths.mistakes(q)}>All mistakes</Link> / {index + 1} of {review.mistakes.length}
        </span>
        <span className="toolbar">
          {prev && (
            <Link className="button" to={paths.mistake(q, prev.group)}>
              Previous
            </Link>
          )}
          {next && (
            <Link className="button" to={paths.mistake(q, next.group)}>
              Next
            </Link>
          )}
        </span>
      </nav>

      <header className="page-head">
        <p className="eyebrow">
          {plural(size, "submission")} · fails {failed} of {p.signature.length} tests
        </p>
        <h1 className="mistake-title">{headline(p.likely_cause)}</h1>
        <p className="small muted">
          Drafted by {p.model}
          {p.confidence && `, ${p.confidence} confidence`}. Check it against the code before you
          approve the message.
        </p>
      </header>

      <div className="pattern">
        <div className="pattern-side">
          <section className="card pattern-side" aria-labelledby="proof">
            <h2 id="proof" className="card-title">
              Proof
            </h2>
            {p.evidence_test ? (
              <div className="pattern-side">
                <div className="evidence">
                  <span className="call">{p.evidence_test}</span>
                  <Checked ok={p.evidence_checked} />
                </div>
                {p.evidence_checked && (
                  <ProofResult call={p.evidence_test} pattern={p} data={data} />
                )}
              </div>
            ) : (
              <p className="small muted">The draft names no test.</p>
            )}
          </section>

          <section className="card pattern-side" aria-labelledby="message">
            <label id="message" className="card-title" htmlFor={`hint-${group}`}>
              Message to these students
            </label>
            <textarea
              id={`hint-${group}`}
              className="textarea"
              value={review.message(p)}
              onChange={(e) => review.update(group, { text: e.target.value })}
            />
            {p.try_this && (
              <div className="evidence small">
                <span className="muted">Suggested input for students</span>
                <span className="call">{p.try_this}</span>
                <Checked ok={p.try_checked} />
              </div>
            )}
            <div className="toolbar">
              <button
                className={`button ${draft.approved ? "" : "primary"}`}
                onClick={() => review.update(group, { approved: !draft.approved })}
              >
                {draft.approved ? "Withdraw approval" : "Approve"}
              </button>
              {draft.approved && (
                <span className="badge good">
                  <Check /> approved
                </span>
              )}
              {draft.approved && next && (
                <Link className="button push-right" to={paths.mistake(q, next.group)}>
                  Next mistake
                </Link>
              )}
            </div>
            <div className="toolbar">
              {draft.text !== undefined && (
                <button
                  className="link-button"
                  onClick={() => review.update(group, { text: undefined })}
                >
                  Restore the draft
                </button>
              )}
              {targets.length > 0 && (
                <select
                  className="select merge-select"
                  aria-label="Merge into another mistake"
                  value=""
                  onChange={(e) => review.merge(group, Number(e.target.value))}
                >
                  <option value="" disabled>
                    Same message as…
                  </option>
                  {targets.map((t) => (
                    <option key={t.group} value={t.group}>
                      {truncate(headline(t.likely_cause))}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {parts.length > 0 && (
              <div className="merged">
                <span className="small muted">Also sent to:</span>
                {parts.map((part) => (
                  <span key={part.group} className="merged-part">
                    {plural(part.size, "submission")}
                    <button
                      className="link-button"
                      onClick={() => review.merge(part.group, undefined)}
                    >
                      take out
                    </button>
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>

        <Samples pattern={p} members={[p, ...parts].flatMap((m) => m.members)} />
      </div>
    </div>
  );
}

function Samples({ pattern: p, members }: { pattern: Pattern; members: string[] }) {
  const [shown, setShown] = useState(0);
  const sample = p.sample[shown];
  const changed = useMemo(
    () => (sample ? changedLines(sample.source, sample.repair) : undefined),
    [sample],
  );

  return (
    <section className="card pattern-side" aria-labelledby="code">
      <div className="toolbar">
        <h2 id="code" className="card-title">
          Their code
        </h2>
        {p.sample.length > 1 && (
          <div className="segmented push-right" role="group" aria-label="Submission">
            {p.sample.map((s, i) => (
              <button key={s.id} aria-pressed={i === shown} onClick={() => setShown(i)}>
                {s.id.replace(/^wrong_\d+_/, "#")}
              </button>
            ))}
          </div>
        )}
      </div>
      {sample ? (
        <>
          <Code
            source={sample.source}
            marked={changed && { lines: changed, label: "changed by the repair" }}
          />
          {changed && changed.size > 0 && (
            <p className="small muted legend">
              <span>
                <i className="swatch changed-swatch" /> Lines an automatic repair changed to make{" "}
                {sample.id} pass
              </span>
            </p>
          )}
          {sample.repair && (
            <details className="disclosure">
              <summary>Show the full repair</summary>
              <p className="small muted">For checking the cause, not for showing students.</p>
              <RepairDiff diff={sample.repair} />
            </details>
          )}
        </>
      ) : (
        <p className="muted small">No sample: none of these submissions load.</p>
      )}
      <details className="disclosure">
        <summary>All {plural(members.length, "submission")}</summary>
        <p className="mono small muted member-list">{members.join(", ")}</p>
      </details>
    </section>
  );
}

function Checked({ ok }: { ok?: boolean }) {
  return ok ? (
    <span className="badge good">
      <Check /> run on every submission here
    </span>
  ) : (
    <span className="badge warning">
      <Warn /> not one of the tests run
    </span>
  );
}

function ProofResult({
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
    <dl className="proof">
      <div>
        <dt className="small muted">These submissions return</dt>
        <dd>
          <Behavior value={pattern.signature[i]} />
        </dd>
      </div>
      <div>
        <dt className="small muted">The reference returns</dt>
        <dd>
          <Behavior value={data.tests[i].expected} />
        </dd>
      </div>
    </dl>
  );
}
