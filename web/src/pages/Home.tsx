import { Link } from "react-router";
import { useIndex } from "../data";
import { plural } from "../format";
import { paths } from "../paths";
import { approvedCount, useDrafts } from "../review";
import type { QuestionSummary } from "../types";

const STEPS = [
  {
    title: "Open an assignment",
    text: "Failing submissions arrive grouped by mistake, largest first, instead of by which tests they failed.",
  },
  {
    title: "Check the proof",
    text: "Each mistake names a test, what these students' code returns on it, and what it should return. Every test was run, not guessed.",
  },
  {
    title: "Approve the message",
    text: "Edit the drafted message, give mistakes that need the same words one message, and export what you approved for every student it covers.",
  },
];

export function Home() {
  const { data: index, error } = useIndex();
  const first = index?.[0];

  return (
    <div className="page">
      <section className="hero">
        <p className="eyebrow">For instructors of programming courses</p>
        <h1>Find the different mistakes hiding behind the same failing tests.</h1>
        <p className="lede">
          An autograder tells you a submission failed. Diagnoscope tells you why. It sorts the
          failing submissions by the mistake behind them, proves each mistake with a test it ran on
          every submission, and drafts a message for the students who made it. You decide what gets
          sent.
        </p>
        <div className="toolbar">
          {first && (
            <Link className="button primary large" to={paths.mistakes(first.question)}>
              Review the demo class
            </Link>
          )}
          <Link className="button large" to="/about">
            How it works
          </Link>
        </div>
      </section>

      <section className="grid" aria-labelledby="assignments">
        <div className="section-head">
          <h2 id="assignments">Demo class</h2>
          <p className="muted small">
            Three assignments from an introductory Python course, with real student submissions from
            the Refactory dataset.
          </p>
        </div>
        {error && <p className="notice">The assignments couldn't be loaded: {error}</p>}
        <div className="assignments">
          {index?.map((q) => (
            <AssignmentCard key={q.question} summary={q} />
          ))}
        </div>
      </section>

      <section className="grid" aria-labelledby="steps">
        <h2 id="steps">A review, step by step</h2>
        <ol className="steps">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <span className="step-number">{i + 1}</span>
              <h3>{step.title}</h3>
              <p className="small muted">{step.text}</p>
            </li>
          ))}
        </ol>
        <ol className="principle" aria-label="How the work is shared">
          <li>
            <span className="who">AI proposes</span>
            <span className="muted">
              tests that might tell submissions apart, and draft messages
            </span>
          </li>
          <li>
            <span className="who">Code execution verifies</span>
            <span className="muted">every test against the reference and every submission</span>
          </li>
          <li>
            <span className="who">Teachers decide</span>
            <span className="muted">which messages go out, edited or as written</span>
          </li>
        </ol>
      </section>
    </div>
  );
}

function AssignmentCard({ summary: q }: { summary: QuestionSummary }) {
  const [drafts] = useDrafts(q.question);
  const approved = approvedCount(drafts);
  return (
    <Link to={paths.mistakes(q.question)} className="card assignment">
      <div>
        <p className="eyebrow">Question {q.question}</p>
        <h3>{q.title}</h3>
        <p className="mono muted">{q.function}()</p>
      </div>
      <dl className="assignment-stats">
        <div>
          <dt>Failing submissions</dt>
          <dd>{q.grouped.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Mistakes to review</dt>
          <dd>{q.mistakes}</dd>
        </div>
        <div>
          <dt>Passing, but look wrong</dt>
          <dd>{q.flagged}</dd>
        </div>
      </dl>
      <div className="assignment-foot">
        <span className="small muted">
          {approved ? `${plural(approved, "message")} approved` : "Not started"}
        </span>
        <span className="assignment-action">{approved ? "Continue review" : "Start review"}</span>
      </div>
    </Link>
  );
}
