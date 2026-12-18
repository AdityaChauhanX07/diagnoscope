import { useState } from "react";
import { Link } from "react-router";
import { Behavior, Check } from "../components/Behavior";
import { Code } from "../components/Code";
import { Ticked } from "../components/Title";
import { mistakeTitle, outcome, plural, shownTest } from "../format";
import { assignmentLabel, paths } from "../paths";
import { useReview } from "../review";
import type { Pattern, QuestionData } from "../types";
import { useData } from "./QuestionLayout";
import { GroupSections } from "./Remaining";

type Filter = "all" | "open" | "approved";

type Sort = "size" | "small" | "confidence";
const CONFIDENCE = { high: 0, medium: 1, low: 2 };

export function Mistakes() {
  const data = useData();
  const review = useReview(data);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState("");
  const [sort, setSort] = useState<Sort>("size");

  const { counts } = data;
  const total = review.mistakes.length;
  const done = review.approved.length;
  const drafted = total > 0;
  const { drafted: covered, remaining } = review.students;
  const isApproved = (p: Pattern) => Boolean(review.drafts[p.group]?.approved);
  const resultOf = (p: Pattern) => outcome(p.signature[shownTest(p, data.tests)]);
  const results = [...new Set(review.mistakes.map(resultOf))].sort();

  const words = query.trim().toLowerCase();
  const matches = (p: Pattern) =>
    !words ||
    [mistakeTitle(p), p.likely_cause, review.message(p), ...p.members].some((text) =>
      text?.toLowerCase().includes(words),
    );
  const shown = review.mistakes
    .filter((p) => filter === "all" || (filter === "approved") === isApproved(p))
    .filter((p) => !result || resultOf(p) === result)
    .filter(matches)
    .sort((a, b) =>
      sort === "small"
        ? review.reach(a) - review.reach(b)
        : sort === "confidence"
          ? CONFIDENCE[a.confidence ?? "low"] - CONFIDENCE[b.confidence ?? "low"]
          : review.reach(b) - review.reach(a),
    );
  const narrowed = Boolean(words || result) || filter !== "all";

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">
          {assignmentLabel(data.question)} · <span className="mono">{data.function}()</span>
        </p>
        <h1>{data.title}</h1>
        {drafted ? (
          <p className="lede">
            {plural(total, "mistake")} with drafted feedback cover {covered} of the{" "}
            {counts.grouped.toLocaleString()} failing submissions. Check each against its verified
            behaviour and approve the feedback; nothing reaches students before you do.
          </p>
        ) : (
          <p className="lede">
            {counts.grouped.toLocaleString()} failing submissions sorted into{" "}
            {plural(counts.finalGroups, "group")} that fail every test in exactly the same way.{" "}
            {data.model
              ? "No group got drafted feedback on this run."
              : "This run didn't use a model, so no group has a likely cause or drafted feedback."}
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
          <dt>{drafted ? "Mistakes" : "Groups"}</dt>
          <dd>{drafted ? total : counts.finalGroups}</dd>
        </div>
        {drafted && (
          <div>
            <dt>Covered by drafted feedback</dt>
            <dd>
              {covered}
              <span className="unit">{Math.round((100 * covered) / counts.grouped)}%</span>
            </dd>
          </div>
        )}
        {drafted && (
          <div>
            <dt>Feedback approved</dt>
            <dd>
              {done}
              <span className="unit">of {total}</span>
            </dd>
          </div>
        )}
      </dl>

      {drafted ? (
        <>
          <div className="toolbar list-tools">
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
            <input
              className="input search"
              type="search"
              placeholder="Search titles, feedback, IDs"
              aria-label="Search mistakes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {results.length > 1 && (
              <select
                className="select"
                aria-label="Result"
                value={result}
                onChange={(e) => setResult(e.target.value)}
              >
                <option value="">Any result</option>
                {results.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            )}
            <select
              className="select"
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="size">Largest first</option>
              <option value="small">Smallest first</option>
              <option value="confidence">Most confident first</option>
            </select>
          </div>

          {shown.length > 0 ? (
            <ol className="mistake-list">
              {shown.map((p) => (
                <MistakeRow
                  key={p.group}
                  pattern={p}
                  data={data}
                  approved={isApproved(p)}
                  size={review.reach(p)}
                />
              ))}
            </ol>
          ) : (
            <div className="empty">
              <p>
                {narrowed && filter !== "approved"
                  ? "No mistake matches."
                  : filter === "approved"
                    ? "No feedback approved yet. Open a mistake to read its evidence and approve its feedback."
                    : "Every mistake has been reviewed."}
              </p>
              {narrowed && (
                <button
                  className="link-button"
                  onClick={() => {
                    setQuery("");
                    setResult("");
                    setFilter("all");
                  }}
                >
                  Show all mistakes
                </button>
              )}
            </div>
          )}

          {remaining > 0 && (
            <div className="callout">
              <div>
                <strong>
                  {plural(remaining, "submission")} {remaining === 1 ? "has" : "have"} no drafted
                  feedback.
                </strong>
                <p className="small muted">
                  Approving every mistake above still leaves these. They're in smaller groups and
                  one-offs, where a teacher's eye does better than a drafted message.
                </p>
              </div>
              <Link className="button" to={paths.remaining(data.question)}>
                Review remaining
              </Link>
            </div>
          )}
        </>
      ) : (
        <GroupSections data={data} review={review} />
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
  const i = shownTest(p, data.tests);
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
          <span className="mistake-name">
            <Ticked text={mistakeTitle(p)} />
          </span>
          {i >= 0 && (
            <span className="mistake-proof small">
              <span className="call">{data.tests[i].call}</span>
              <span className="muted">gives</span> <Behavior value={p.signature[i]} />
              <span className="muted">instead of</span> <Behavior value={data.tests[i].expected} />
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
