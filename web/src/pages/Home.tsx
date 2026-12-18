import { Link } from "react-router";
import { useIndex } from "../data";
import { plural } from "../format";

export function Home() {
  const { data: index, error } = useIndex();

  return (
    <div className="page">
      <section className="hero">
        <p className="eyebrow">For instructors of programming courses</p>
        <h1>Find the different mistakes hiding behind the same failing tests.</h1>
        <p className="lede">
          An autograder tells you a submission failed. When two hundred submissions fail the same
          way, it can't tell you whether that's one misunderstanding or ten. Diagnoscope generates
          new tests, runs them, and keeps the few that pull those submissions apart, so each group
          you look at has one cause.
        </p>
        <ol className="principle" aria-label="How the work is shared">
          <li>
            <span className="who">AI proposes</span>
            <span className="muted">inputs that might separate attempts, and draft hints</span>
          </li>
          <li>
            <span className="who">Code execution verifies</span>
            <span className="muted">every input against the reference and every attempt</span>
          </li>
          <li>
            <span className="who">Teachers decide</span>
            <span className="muted">which hints go out, edited or as written</span>
          </li>
        </ol>
      </section>

      <section className="grid" aria-labelledby="assignments">
        <h2 id="assignments">Assignments</h2>
        {error && <p className="notice">The results couldn't be loaded: {error}</p>}
        <div className="assignments">
          {index?.map((q) => (
            <Link key={q.question} to={`/q/${q.question}`} className="card assignment">
              <div>
                <p className="eyebrow">Question {q.question}</p>
                <h3>{q.title}</h3>
                <p className="mono muted">{q.function}()</p>
              </div>
              <dl className="assignment-stats">
                <div>
                  <dt>Buggy attempts</dt>
                  <dd>{q.grouped.toLocaleString()}</dd>
                </div>
                <div>
                  <dt>Groups, original tests</dt>
                  <dd>{q.baselineGroups}</dd>
                </div>
                <div>
                  <dt>Groups, with Diagnoscope</dt>
                  <dd>{q.finalGroups}</dd>
                </div>
              </dl>
              <p className="small muted">
                {plural(q.testsAdded, "test")} added to the {q.originalTests} the course used
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
