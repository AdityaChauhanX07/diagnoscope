import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useLocation } from "react-router";
import { Behavior } from "../components/Behavior";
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

const PRINCIPLES = [
  {
    who: "AI proposes",
    text: "tests that might tell submissions apart, and a draft message for each mistake.",
  },
  {
    who: "Code execution verifies",
    text: "every test against the reference solution and every submission, in a sandbox.",
  },
  { who: "Teachers decide", text: "which messages go out, edited or as written." },
];

export function Home() {
  const { data: index, error } = useIndex();
  const first = index?.[0];
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  const total = (key: "grouped" | "mistakes" | "flagged") =>
    index?.reduce((sum, q) => sum + q[key], 0) ?? 0;

  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-text">
          <p className="pill">For instructors of programming courses</p>
          <h1>Find the different mistakes hiding behind the same failing tests.</h1>
          <p className="lede">
            An autograder tells you a submission failed. Diagnoscope tells you why. It sorts failing
            submissions by the mistake behind them, proves each mistake with a test it ran on every
            submission, and drafts a message for the students who made it. You decide what gets
            sent.
          </p>
          <div className="toolbar">
            {first && (
              <Link className="button primary large" to={paths.mistakes(first.question)}>
                Review the demo class
              </Link>
            )}
            <Link className="button large" to="/#your-class">
              Run it on your class
            </Link>
          </div>
          {index && (
            <dl className="hero-facts" aria-label="Across the demo class">
              <div>
                <dt>failing submissions</dt>
                <dd>{total("grouped").toLocaleString()}</dd>
              </div>
              <div>
                <dt>mistakes with a drafted message</dt>
                <dd>{total("mistakes")}</dd>
              </div>
              <div>
                <dt>passing, but look wrong</dt>
                <dd>{total("flagged")}</dd>
              </div>
            </dl>
          )}
        </div>
        <HeroFigure />
      </section>

      <section className="band" aria-label="How the work is shared">
        <ol className="principles">
          {PRINCIPLES.map((p, i) => (
            <li key={p.who}>
              <span className="principle-number">0{i + 1}</span>
              <strong>{p.who}</strong>
              <span>{p.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-section" id="demo" aria-labelledby="demo-title">
        <div className="section-head">
          <p className="eyebrow">Demo class</p>
          <h2 id="demo-title">Three assignments, real submissions</h2>
          <p className="muted">
            From an introductory Python course, with student code from the Refactory dataset. Your
            approvals are saved in this browser.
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

      <section className="home-section" aria-labelledby="steps">
        <div className="section-head">
          <p className="eyebrow">The review</p>
          <h2 id="steps">Three steps per assignment</h2>
        </div>
        <ol className="steps">
          {STEPS.map((step, i) => (
            <li key={step.title} className="card">
              <span className="step-number">{i + 1}</span>
              <h3>{step.title}</h3>
              <p className="small muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

// Question 3 of the demo class as the engine split it: 58 submissions fail the
// four course tests identically, and remove_extras([0]) tells them apart.
const SPLIT = [
  { size: 48, behavior: "E:TypeError", wrong: true },
  { size: 6, behavior: "V:None", wrong: true },
  { size: 2, behavior: "V:[0]", wrong: false },
  { size: 1, behavior: "E:ValueError", wrong: true },
  { size: 1, behavior: "TIMEOUT", wrong: true },
];

function HeroFigure() {
  return (
    <figure className="hero-figure">
      <div className="figure-card">
        <div className="figure-row">
          <p className="figure-label">The course's 4 tests</p>
          <div className="figure-bar">
            <span className="figure-seg neutral" style={{ flexGrow: 58 }}>
              58
            </span>
          </div>
          <p className="small muted">58 submissions fail them in exactly the same way.</p>
        </div>
        <div className="figure-added">
          <span className="figure-plus">+</span>
          <span className="call">remove_extras([0])</span>
          <span className="small muted">added by Diagnoscope</span>
        </div>
        <div className="figure-row">
          <p className="figure-label">With the added test</p>
          <div className="figure-bar">
            {SPLIT.map((s, i) => (
              <span
                key={s.behavior}
                className={`figure-seg ${i === 0 ? "lead" : s.wrong ? "split" : "neutral"}`}
                style={{ flexGrow: s.size }}
              >
                {s.size > 3 ? s.size : ""}
              </span>
            ))}
          </div>
          <ul className="figure-legend">
            {SPLIT.map((s) => (
              <li key={s.behavior}>
                <strong>{s.size}</strong> <Behavior value={s.behavior} />
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="figure-mistake" aria-hidden="true">
        <p className="figure-label">Mistake 1 · 48 submissions</p>
        <p className="figure-cause">
          Attempts to add an integer element directly to a list using the plus-equals operator,
          which causes a TypeError.
        </p>
        <div className="figure-actions">
          <span className="button primary small-button">Approve message</span>
          <span className="small muted">Proof: remove_extras([1, 1, 1, 2, 3])</span>
        </div>
      </div>
      <figcaption className="visually-hidden">
        In question 3 of the demo class, 58 submissions fail the course's four tests the same way.
        One test Diagnoscope added, remove_extras([0]), splits them: 48 raise TypeError, 6 return
        None, 2 return [0], one raises ValueError and one runs past the time limit.
      </figcaption>
    </figure>
  );
}

function AssignmentCard({ summary: q, id }: { summary: QuestionSummary; id?: string }) {
  const [drafts] = useDrafts(reviewKey({ question: q.question, id }));
  const approved = approvedCount(drafts);
  return (
    <Link to={paths.mistakes(q.question)} className="card assignment">
      <div className="assignment-top">
        <span className="eyebrow">{assignmentLabel(q.question)}</span>
        <span className={`state ${approved ? "started" : ""}`}>
          {approved ? `${plural(approved, "message")} approved` : "Not started"}
        </span>
      </div>
      <div>
        <h3>{q.title}</h3>
        <p className="mono small muted">{q.function}()</p>
      </div>
      <dl className="assignment-stats">
        <div>
          <dt>Failing</dt>
          <dd>{q.grouped.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Mistakes</dt>
          <dd>{q.mistakes}</dd>
        </div>
        <div>
          <dt>Look wrong</dt>
          <dd>{q.flagged}</dd>
        </div>
      </dl>
      <div className="assignment-foot">
        <div className="meter" aria-hidden="true">
          <span style={{ width: `${q.mistakes ? (100 * approved) / q.mistakes : 0}%` }} />
        </div>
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
  const [dragging, setDragging] = useState(false);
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

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      open(e.dataTransfer.files[0]);
    },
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
    <section className="home-section" id="your-class" aria-labelledby="your-class-title">
      <div className="section-head">
        <p className="eyebrow">Your class</p>
        <h2 id="your-class-title">Run it on your own assignment</h2>
        <p className="muted">
          Diagnoscope runs on your machine and writes one results file. Open it here to review; it
          stays in this browser and nothing is uploaded.
        </p>
      </div>
      {local === undefined ? null : local ? (
        <div className="assignments">
          <AssignmentCard summary={summarize(local)} id={local.id} />
          <div className={`card dropzone ${dragging ? "dragging" : ""}`} {...drop}>
            <p className="small muted">
              Opened from a results file. Approved messages are kept with it until you remove it.
              Drop a newer file here to replace it.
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
            <span className="step-number">1</span>
            <h3>Put the assignment in a folder</h3>
            <pre className="code folder">{FOLDER}</pre>
          </li>
          <li>
            <span className="step-number">2</span>
            <h3>Run Diagnoscope on it</h3>
            <pre className="code folder">python scripts/run_class.py my-class</pre>
            <p className="small muted">
              From a copy of the Diagnoscope repository, with Docker running and a Gemini key in{" "}
              <span className="mono">GEMINI_API_KEY</span>. Add{" "}
              <span className="mono option">--no-llm</span> to group the submissions without
              drafting messages.
            </p>
          </li>
          <li>
            <span className="step-number">3</span>
            <h3>Open the results</h3>
            <div className={`dropzone ${dragging ? "dragging" : ""}`} {...drop}>
              <UploadIcon />
              <p className="small muted">
                Drop <span className="mono">my-class/diagnoscope.json</span> here, or
              </p>
              {picker}
            </div>
          </li>
        </ol>
      )}
      {error && (
        <p className="notice critical" role="alert">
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

const UploadIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />
  </svg>
);
