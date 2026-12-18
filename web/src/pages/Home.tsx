import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useIndex } from "../data";
import { plural } from "../format";
import { openResults, removeClass, ResultsError, summarize, useLocalClass } from "../local";
import { assignmentLabel, paths } from "../paths";
import { approvedCount, reviewKey, useDrafts } from "../review";
import type { QuestionData, QuestionSummary } from "../types";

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
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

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

      <YourClass />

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

function AssignmentCard({ summary: q, id }: { summary: QuestionSummary; id?: string }) {
  const [drafts] = useDrafts(reviewKey({ question: q.question, id }));
  const approved = approvedCount(drafts);
  return (
    <Link to={paths.mistakes(q.question)} className="card assignment">
      <div>
        <p className="eyebrow">{assignmentLabel(q.question)}</p>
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

const FOLDER = `my-class/
  task.md        the task, title first
  reference.py   a working solution
  tests.txt      one call per line
  submissions/   one .py per student
  rules.py       optional input rules`;

function YourClass() {
  const local = useLocalClass();
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  const open = async (file: File | undefined) => {
    if (!file) return;
    setError(undefined);
    try {
      await openResults(file);
    } catch (err) {
      setError(err instanceof ResultsError ? err.message : `The file couldn't be saved: ${err}`);
    }
    if (input.current) input.current.value = "";
  };

  const picker = (
    <label className={local ? "button" : "button primary"}>
      {local ? "Open another file" : "Open results"}
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="visually-hidden"
        onChange={(e) => open(e.target.files?.[0])}
      />
    </label>
  );

  return (
    <section className="grid" id="your-class" aria-labelledby="your-class-title">
      <div className="section-head">
        <h2 id="your-class-title">Your class</h2>
        <p className="muted small">
          Run Diagnoscope on your own assignment, then review it here. The results file stays in
          this browser; nothing is uploaded.
        </p>
      </div>
      {local === undefined ? null : local ? (
        <div className="assignments">
          <AssignmentCard summary={summarize(local)} id={local.id} />
          <div className="class-actions">
            <p className="small muted">
              Opened from a results file. Approved messages are kept with it until you remove it.
            </p>
            <div className="toolbar">
              {picker}
              <RemoveButton data={local} />
            </div>
          </div>
        </div>
      ) : (
        <ol className="card class-steps">
          <li>
            <h3>Put the assignment in a folder</h3>
            <pre className="code folder">{FOLDER}</pre>
          </li>
          <li>
            <h3>Run Diagnoscope on it</h3>
            <p className="small muted">
              From a copy of the Diagnoscope repository, with Docker running and a Gemini key in{" "}
              <span className="mono">GEMINI_API_KEY</span>. Add{" "}
              <span className="mono option">--no-llm</span> to group the submissions without
              drafting messages.
            </p>
            <pre className="code folder">python scripts/run_class.py my-class</pre>
          </li>
          <li>
            <h3>Open the results</h3>
            <p className="small muted">
              The run writes <span className="mono">my-class/diagnoscope.json</span>.
            </p>
            <div className="toolbar">{picker}</div>
          </li>
        </ol>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function RemoveButton({ data }: { data: QuestionData }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className="button" onClick={() => setAsking(true)}>
        Remove
      </button>
    );
  }
  return (
    <>
      <span className="small">Remove the class and its approved messages from this browser?</span>
      <button className="button danger" onClick={() => removeClass(data)}>
        Remove
      </button>
      <button className="button" onClick={() => setAsking(false)}>
        Keep
      </button>
    </>
  );
}
