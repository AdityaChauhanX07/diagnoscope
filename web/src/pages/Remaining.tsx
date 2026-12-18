import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Behavior } from "../components/Behavior";
import { Ticked } from "../components/Title";
import { mistakeTitle, plural, truncate } from "../format";
import { assignmentLabel, paths } from "../paths";
import { groupSize, useReview } from "../review";
import type { Pattern, QuestionData } from "../types";
import { useData } from "./QuestionLayout";

/** Failing submissions that no drafted mistake covers. */
export function Remaining() {
  const data = useData();
  const review = useReview(data);
  const { remaining } = review.students;
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">
          {assignmentLabel(data.question)} · <span className="mono">{data.function}()</span>
        </p>
        <h1>Remaining submissions</h1>
        <p className="lede">
          {remaining
            ? `${plural(remaining, "failing submission")} ${remaining === 1 ? "has" : "have"} no drafted feedback yet. Each group below fails every test in exactly the same way; add one to a mistake when its feedback fits, or read the submissions yourself.`
            : "Every failing submission is covered by a mistake with drafted feedback."}
        </p>
      </header>
      <GroupSections data={data} review={review} />
    </div>
  );
}

/** The groups without a drafted cause: groups of three or more, then the
 * one-offs. Without any drafts these are all of an assignment's groups. */
export function GroupSections({
  data,
  review,
}: {
  data: QuestionData;
  review: ReturnType<typeof useReview>;
}) {
  const drafted = review.mistakes.length > 0;
  const sizes = review.smaller.map((p) => p.size);
  const list = (patterns: Pattern[]) => (
    <GroupList patterns={patterns} data={data} review={drafted ? review : undefined} />
  );

  return (
    <>
      {review.smaller.length > 0 && (
        <section className="section" aria-labelledby="smaller">
          <div className="section-title">
            <h2 id="smaller">{drafted ? "Smaller groups" : "Groups"}</h2>
            <p className="muted small">
              {plural(groupSize(review.smaller), "submission")} in{" "}
              {plural(review.smaller.length, "group")} of {Math.min(...sizes)} to{" "}
              {Math.max(...sizes)}.
              {drafted &&
                " Only the larger groups get drafted feedback, which keeps model calls few."}
            </p>
          </div>
          {list(review.smaller)}
        </section>
      )}
      {review.rare.length > 0 && (
        <section className="section" id="rare" aria-labelledby="rare-title">
          <div className="section-title">
            <h2 id="rare-title">One-off submissions</h2>
            <p className="muted small">
              {plural(groupSize(review.rare), "submission")} in{" "}
              {plural(review.rare.length, "group")} of one or two: too few to generalize from, so
              they're worth reading one by one.
            </p>
          </div>
          {list(review.rare)}
        </section>
      )}
    </>
  );
}

// Lists longer than this open with their largest groups only.
const LONG = 12;

function GroupList({
  patterns,
  data,
  review,
}: {
  patterns: Pattern[];
  data: QuestionData;
  review?: ReturnType<typeof useReview>;
}) {
  const q = data.question;
  const [all, setAll] = useState(patterns.length <= LONG);
  const rows = all ? patterns : patterns.slice(0, LONG);
  return (
    <div className="table-scroll">
      <table className="table group-table">
        <thead>
          <tr>
            <th className="num">Size</th>
            <th>First failing test</th>
            <th>Result</th>
            <th>Submissions</th>
            {review && <th>Feedback</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const i = p.signature.findIndex((b, j) => b !== data.tests[j].expected);
            const into = review?.drafts[p.group]?.into;
            const target = review?.mistakes.find((m) => m.group === into);
            return (
              <tr key={p.group}>
                <td className="num">{p.size}</td>
                <td className="call">{data.tests[i]?.call}</td>
                <td>{i >= 0 && <Behavior value={p.signature[i]} />}</td>
                <td className="mono small">
                  {p.members.slice(0, 3).map((id, j) => (
                    <span key={id}>
                      {j > 0 && ", "}
                      <Link to={`${paths.compare(q)}?a=${id}`} title="Read its code">
                        {id}
                      </Link>
                    </span>
                  ))}
                  {p.members.length > 3 && (
                    <span className="muted"> and {p.members.length - 3} more</span>
                  )}
                </td>
                {review && (
                  <td>
                    {target ? (
                      <span className="small">
                        Gets{" "}
                        <Link to={paths.mistake(q, target.group)}>
                          <Ticked text={mistakeTitle(target)} />
                        </Link>{" "}
                        <button
                          className="link-button"
                          onClick={() => review.merge(p.group, undefined)}
                        >
                          take out
                        </button>
                      </span>
                    ) : (
                      <select
                        className="select merge-select"
                        aria-label={`Add group ${p.group} to a mistake`}
                        value=""
                        onChange={(e) => review.merge(p.group, Number(e.target.value))}
                      >
                        <option value="" disabled>
                          Add to a mistake…
                        </option>
                        {review.mistakes.map((m) => (
                          <option key={m.group} value={m.group}>
                            {truncate(mistakeTitle(m).replaceAll("`", ""), 48)}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!all && (
        <button className="button show-more" onClick={() => setAll(true)}>
          Show all {patterns.length}
        </button>
      )}
    </div>
  );
}
