import { Link, Outlet, useOutletContext, useParams } from "react-router";
import { useQuestion } from "../data";
import type { QuestionData } from "../types";

export function QuestionLayout() {
  const { n = "" } = useParams();
  const { data, error } = useQuestion(n);

  if (error) {
    return (
      <div className="page">
        <div className="empty">
          <h2>No results for assignment {n}</h2>
          <p className="muted">
            Diagnoscope hasn't been run on it yet. <Link to="/">See the assignments it has.</Link>
          </p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="page" aria-busy="true">
        <p className="muted">Loading results…</p>
      </div>
    );
  }
  // Keyed so that per-assignment state (selection, drafts) starts fresh.
  return <Outlet key={n} context={data} />;
}

export const useData = () => useOutletContext<QuestionData>();
