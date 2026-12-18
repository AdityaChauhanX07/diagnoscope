import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Behavior, Check, Warn } from "../components/Behavior";
import { Code, RepairDiff } from "../components/Code";
import { useShortcuts } from "../components/hooks";
import { Ticked } from "../components/Title";
import { mistakeTitle, plural, truncate } from "../format";
import { assignmentLabel, paths } from "../paths";
import { changedLines } from "../repair";
import { useReview } from "../review";
import type { Pattern, QuestionData } from "../types";
import { useData } from "./QuestionLayout";

// Set on the way to the next mistake, so its page can offer to undo.
type Arrival = { approved?: number } | null;

export function Mistake() {
  const data = useData();
  const review = useReview(data);
  const navigate = useNavigate();
  const arrival = useLocation().state as Arrival;
  const editor = useRef<HTMLTextAreaElement>(null);
  const group = Number(useParams().group);
  const p = data.patterns.find((m) => m.group === group);
  const q = data.question;

  const index = p ? review.mistakes.indexOf(p) : -1;
  const prev = review.mistakes[index - 1];
  const next = review.mistakes[index + 1];
  const draft = review.drafts[group] ?? {};
  const open = (m: Pattern | undefined, state?: Arrival) =>
    m && navigate(paths.mistake(q, m.group), { state });
  const approve = () => {
    review.update(group, { approved: true });
    open(next, { approved: group });
  };
  useShortcuts({
    j: () => open(next),
    k: () => open(prev),
    s: () => open(next),
    a: () => index >= 0 && !draft.approved && approve(),
    e: () => editor.current?.focus(),
  });

  if (!p?.likely_cause) {
    return (
      <div className="page">
        <div className="empty">
          <h2>No drafted feedback for group {group}</h2>
          <p className="muted">
            <Link to={paths.mistakes(q)}>Back to the mistakes</Link>
          </p>
        </div>
      </div>
    );
  }

  const into = draft.into;
  if (into !== undefined) {
    const target = review.mistakes.find((m) => m.group === into);
    return (
      <div className="page">
        <div className="empty">
          <h2>Merged into another mistake</h2>
          <p className="muted">
            These {plural(p.size, "submission")} now get the feedback of{" "}
            <Link to={paths.mistake(q, into)}>
              {target ? <Ticked text={mistakeTitle(target)} /> : "the mistake they joined"}
            </Link>
            .{" "}
            <button className="link-button" onClick={() => review.merge(group, undefined)}>
              Split them back out
            </button>
          </p>
        </div>
      </div>
    );
  }

  const parts = review.parts(p);
  const size = review.reach(p);
  const failed = p.signature.filter((b, i) => b !== data.tests[i].expected).length;
  const targets = review.mistakes.filter((m) => m !== p);
  const undone = review.mistakes.find((m) => m.group === arrival?.approved);

  return (
    <div className="page mistake-page">
      <nav className="mistake-nav" aria-label="Mistakes">
        <ol className="crumbs">
          <li>
            <Link to={paths.mistakes(q)}>{assignmentLabel(q)}</Link>
          </li>
          <li>
            <Link to={paths.mistakes(q)}>Mistakes</Link>
          </li>
          <li aria-current="page">
            {index + 1} of {review.mistakes.length}
          </li>
        </ol>
        <span className="pager">
          <PagerLink to={prev && paths.mistake(q, prev.group)} label="Previous mistake (K)">
            <Arrow left />
          </PagerLink>
          <PagerLink to={next && paths.mistake(q, next.group)} label="Next mistake (J)">
            <Arrow />
          </PagerLink>
        </span>
      </nav>

      {undone && review.drafts[undone.group]?.approved && (
        <p className="notice good" role="status">
          <Check /> Approved the feedback for <Ticked text={mistakeTitle(undone)} />.
          <button
            className="link-button"
            onClick={() => {
              review.update(undone.group, { approved: false });
              open(undone);
            }}
          >
            Undo
          </button>
        </p>
      )}

      <header className="mistake-head">
        <div className="mistake-meta">
          <span className="badge">{plural(size, "submission")}</span>
          <span className="badge">
            fails {failed} of {p.signature.length} tests
          </span>
          {draft.approved ? (
            <span className="badge good">
              <Check /> Approved
            </span>
          ) : (
            <span className="badge accent">To review</span>
          )}
        </div>
        <h1 className="mistake-title">
          <Ticked text={mistakeTitle(p)} />
        </h1>
        <div className="cause">
          <p>
            <span className="cause-label">Likely cause</span> {p.likely_cause}
          </p>
          <details className="explain">
            <summary>
              Drafted by {p.model}
              {p.confidence && `, which rates its confidence ${p.confidence}`}
            </summary>
            <p className="small">
              The confidence is the model's own rating; nothing measures it. What is checked is the
              behaviour below: every submission in this group ran that test and gave the same
              result. The cause is the model's reading of three of them, so check it against their
              code before you approve the feedback.
            </p>
          </details>
        </div>
      </header>

      <div className="pattern">
        <div className="pattern-side">
          <section className="card proof-card" aria-labelledby="proof">
            <div className="card-title-row">
              <h2 id="proof" className="card-title">
                Verified behaviour
              </h2>
              {p.evidence_test && <Checked ok={p.evidence_checked} size={size} />}
            </div>
            {p.evidence_test ? (
              <>
                <p className="call proof-call">{p.evidence_test}</p>
                {p.evidence_checked && (
                  <ProofResult call={p.evidence_test} pattern={p} data={data} />
                )}
              </>
            ) : (
              <p className="small muted">The draft names no test.</p>
            )}
          </section>

          <section className="card message-card" aria-labelledby="message">
            <div className="card-title-row">
              <label id="message" className="card-title" htmlFor={`hint-${group}`}>
                {draft.approved ? "Approved feedback" : "Draft feedback"}
              </label>
              {draft.text !== undefined && (
                <button
                  className="link-button"
                  onClick={() => review.update(group, { text: undefined })}
                >
                  Restore the draft
                </button>
              )}
            </div>
            <textarea
              id={`hint-${group}`}
              ref={editor}
              className="textarea"
              value={review.message(p)}
              onChange={(e) => review.update(group, { text: e.target.value })}
              onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
            />
            {p.try_this && (
              <div className="evidence small">
                <span className="muted">Input it suggests students try</span>
                <span className="call">{p.try_this}</span>
                <Checked ok={p.try_checked} size={size} />
              </div>
            )}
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
            {targets.length > 0 && (
              <div className="merge-row">
                <span className="small muted">Same feedback fits another mistake?</span>
                <select
                  className="select merge-select"
                  aria-label="Merge into another mistake"
                  value=""
                  onChange={(e) => review.merge(group, Number(e.target.value))}
                >
                  <option value="" disabled>
                    Send its feedback instead…
                  </option>
                  {targets.map((t) => (
                    <option key={t.group} value={t.group}>
                      {truncate(mistakeTitle(t).replaceAll("`", ""), 48)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>
        </div>

        <Samples
          key={p.group}
          pattern={p}
          members={[p, ...parts].flatMap((m) => m.members)}
          sources={data.sources}
        />
      </div>

      <div className="action-bar" role="group" aria-label="Review">
        {draft.approved ? (
          <>
            {next ? (
              <Link className="button primary" to={paths.mistake(q, next.group)}>
                Next mistake <Arrow /> <kbd>J</kbd>
              </Link>
            ) : (
              <Link className="button primary" to={paths.mistakes(q)}>
                All mistakes
              </Link>
            )}
            <button className="button" onClick={() => review.update(group, { approved: false })}>
              Withdraw approval
            </button>
          </>
        ) : (
          <>
            <button className="button primary" onClick={approve}>
              <Check /> {next ? "Approve and next" : "Approve"} <kbd>A</kbd>
            </button>
            {next && (
              <>
                <button className="button" onClick={() => review.update(group, { approved: true })}>
                  Approve only
                </button>
                <Link className="button quiet" to={paths.mistake(q, next.group)}>
                  Skip <kbd>S</kbd>
                </Link>
              </>
            )}
          </>
        )}
        <span className="keys small muted" aria-hidden="true">
          <kbd>J</kbd> <kbd>K</kbd> move · <kbd>E</kbd> edit · <kbd>Esc</kbd> done editing
        </span>
      </div>
    </div>
  );
}

function Samples({
  pattern: p,
  members,
  sources,
}: {
  pattern: Pattern;
  members: string[];
  sources: Record<string, string>;
}) {
  // The representative samples come first: only they carry a repair.
  const ids = useMemo(
    () => [...new Set([...p.sample.map((s) => s.id), ...members])],
    [p.sample, members],
  );
  const [shown, setShown] = useState(0);
  const [copied, setCopied] = useState(false);
  const id = ids[shown];
  const sample = p.sample.find((s) => s.id === id);
  const source = sample?.source ?? sources[id];
  const changed = useMemo(
    () => (sample ? changedLines(sample.source, sample.repair) : undefined),
    [sample],
  );
  const show = (i: number) => {
    setShown((i + ids.length) % ids.length);
    setCopied(false);
  };
  const copy = () =>
    navigator.clipboard.writeText(source).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });

  return (
    <section className="card pattern-side code-card" aria-labelledby="code">
      <div className="code-head">
        <h2 id="code" className="card-title">
          Their code
        </h2>
        <div className="sample-nav">
          <button
            className="icon-button"
            onClick={() => show(shown - 1)}
            aria-label="Previous submission"
          >
            <Arrow left />
          </button>
          <select
            className="select sample-select"
            aria-label="Submission"
            value={shown}
            onChange={(e) => show(Number(e.target.value))}
          >
            {ids.map((member, i) => (
              <option key={member} value={i}>
                {member}
                {i < p.sample.length ? " (sample)" : ""}
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            onClick={() => show(shown + 1)}
            aria-label="Next submission"
          >
            <Arrow />
          </button>
        </div>
      </div>
      <p className="small muted sample-count">
        {shown + 1} of {plural(ids.length, "submission")}
        {sample && " · one of the samples the cause was drafted from"}
      </p>
      {source ? (
        <>
          <div className="code-wrap">
            <Code
              source={source}
              marked={changed && { lines: changed, label: "changed by the repair" }}
            />
            <button className="button small copy" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          {changed && changed.size > 0 && (
            <p className="small muted legend">
              <span>
                <i className="swatch changed-swatch" /> Lines an automatic repair changed to make{" "}
                {id} pass
              </span>
            </p>
          )}
          {sample?.repair && (
            <details className="disclosure">
              <summary>Show the full repair</summary>
              <p className="small muted">For checking the cause, not for showing students.</p>
              <RepairDiff diff={sample.repair} />
            </details>
          )}
        </>
      ) : (
        <p className="muted small">No code for this submission.</p>
      )}
    </section>
  );
}

function Checked({ ok, size }: { ok?: boolean; size: number }) {
  return ok ? (
    <span className="badge good">
      <Check /> ran on all {size}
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
      <div className="proof-got">
        <dt className="small muted">These submissions give</dt>
        <dd>
          <Behavior value={pattern.signature[i]} />
        </dd>
      </div>
      <div className="proof-want">
        <dt className="small muted">The reference gives</dt>
        <dd>
          <Behavior value={data.tests[i].expected} />
        </dd>
      </div>
    </dl>
  );
}

function PagerLink({
  to,
  label,
  children,
}: {
  to: string | undefined;
  label: string;
  children: ReactNode;
}) {
  return to ? (
    <Link className="icon-button" to={to} aria-label={label} title={label}>
      {children}
    </Link>
  ) : (
    <span className="icon-button disabled" aria-hidden="true">
      {children}
    </span>
  );
}

const Arrow = ({ left }: { left?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
    <path
      d={left ? "M13 8H3.5M7.5 3.5 3 8l4.5 4.5" : "M3 8h9.5M8.5 3.5 13 8l-4.5 4.5"}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
