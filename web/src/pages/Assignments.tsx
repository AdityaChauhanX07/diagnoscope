import { Link } from "react-router";
import { AssignmentCard } from "../components/AssignmentCard";
import { useIndex } from "../data";
import { summarize, useLocalClass } from "../local";

export function Assignments() {
  const { data: index, error } = useIndex();
  const local = useLocalClass();

  return (
    <div className="page">
      <header className="page-head">
        <h1>Assignments</h1>
        <p className="lede">
          Three assignments from an introductory Python course, with real submissions from the
          Refactory dataset. New here? Start with question 3.
        </p>
      </header>
      {error && <p className="notice">The assignments couldn't be loaded: {error}</p>}
      <div className="assignments">
        {index?.map((q) => (
          <AssignmentCard key={q.question} summary={q} start={q.question === 3} />
        ))}
      </div>

      <section className="section" aria-labelledby="yours">
        <div className="section-title">
          <h2 id="yours">Your class</h2>
        </div>
        {local ? (
          <div className="assignments">
            <AssignmentCard summary={summarize(local)} id={local.id} />
            <p className="small muted">
              Opened from a results file in this browser.{" "}
              <Link to="/your-class">Open another or remove it</Link>.
            </p>
          </div>
        ) : (
          <p className="muted">
            Nothing opened in this browser yet.{" "}
            <Link to="/your-class">Open a results file or set Diagnoscope up</Link> for your own
            assignment.
          </p>
        )}
      </section>
    </div>
  );
}
