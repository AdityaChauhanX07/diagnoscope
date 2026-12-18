import { Link } from "react-router";
import { plural } from "../format";
import { assignmentLabel, paths } from "../paths";
import { approvedCount, reviewKey, useDrafts } from "../review";
import type { QuestionSummary } from "../types";

/** One assignment to review: its size, how much the drafts cover, and how far
 * this browser's review has come. */
export function AssignmentCard({
  summary: q,
  id,
  start,
}: {
  summary: QuestionSummary;
  id?: string;
  start?: boolean;
}) {
  const [drafts] = useDrafts(reviewKey({ question: q.question, id }));
  const approved = approvedCount(drafts);
  const covered = q.covered ?? 0;
  const share = q.grouped ? covered / q.grouped : 0;
  return (
    <Link to={paths.mistakes(q.question)} className="card assignment">
      <div className="assignment-top">
        <span className="eyebrow">{assignmentLabel(q.question)}</span>
        {start && !approved && <span className="badge accent">Start here</span>}
      </div>
      <div>
        <h3>{q.title}</h3>
        <p className="mono small muted">{q.function}()</p>
      </div>
      <p className="assignment-line">
        <strong>{q.grouped.toLocaleString()}</strong> failing · <strong>{q.mistakes}</strong>{" "}
        {q.mistakes === 1 ? "mistake" : "mistakes"} · <strong>{q.flagged}</strong> flagged
      </p>
      {q.mistakes > 0 && (
        <div className="coverage">
          <div className="meter" aria-hidden="true">
            <span className="drafted" style={{ width: `${100 * share}%` }} />
          </div>
          <p className="small muted">
            Drafted feedback covers {covered} of them ({Math.round(100 * share)}%)
          </p>
        </div>
      )}
      <div className="assignment-foot">
        <span className="small muted">
          {approved
            ? `${approved} of ${plural(q.mistakes, "message")} approved`
            : q.mistakes
              ? `${plural(q.mistakes, "message")} to review`
              : "Groups to read"}
        </span>
        <span className="assignment-action">
          {approved ? "Continue review" : "Start review"} <span aria-hidden="true">→</span>
        </span>
      </div>
    </Link>
  );
}
