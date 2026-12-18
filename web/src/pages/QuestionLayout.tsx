import type { ReactNode } from "react";
import { Link, useOutletContext, useParams } from "react-router";
import { PageSkeleton, Workspace } from "../components/Workspace";
import { useQuestion } from "../data";
import { useLocalClass } from "../local";
import { YOUR_CLASS } from "../paths";
import type { QuestionData } from "../types";

export function QuestionLayout() {
  const { n = "" } = useParams();
  return n === String(YOUR_CLASS) ? <LocalResults /> : <SavedResults n={n} />;
}

function SavedResults({ n }: { n: string }) {
  const { data, error } = useQuestion(n);
  if (error) {
    return (
      <Missing title={`No results for assignment ${n}`}>
        Diagnoscope hasn't been run on it yet.{" "}
        <Link to="/assignments">See the assignments it has.</Link>
      </Missing>
    );
  }
  // Keyed so that per-assignment state (selection, drafts) starts fresh.
  return data ? <Workspace key={n} data={data} /> : <Loading />;
}

function LocalResults() {
  const data = useLocalClass();
  if (data === null) {
    return (
      <Missing title="No class opened in this browser">
        Results from your own class live only in the browser that opened them.{" "}
        <Link to="/your-class">Open your results file</Link> here.
      </Missing>
    );
  }
  return data ? <Workspace key={data.id} data={data} /> : <Loading />;
}

// The workspace's outline, so the page doesn't jump when the results arrive.
const Loading = () => (
  <div className="workspace" aria-busy="true" aria-label="Loading results">
    <aside className="sidebar">
      <span className="bone line-bone" />
      <span className="bone block-bone" />
    </aside>
    <div className="workspace-main">
      <PageSkeleton />
    </div>
  </div>
);

function Missing({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="page">
      <div className="empty">
        <h2>{title}</h2>
        <p className="muted">{children}</p>
      </div>
    </div>
  );
}

export const useData = () => useOutletContext<QuestionData>();
