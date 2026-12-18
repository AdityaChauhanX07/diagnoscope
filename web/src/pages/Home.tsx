import { useState } from "react";
import { Link } from "react-router";
import { AssignmentCard } from "../components/AssignmentCard";
import { Behavior } from "../components/Behavior";
import { useIndex } from "../data";
import { sentence } from "../format";
import { paths } from "../paths";

// sentence() reads for one submission; most of the demo's groups are several.
const PLURAL: Record<string, string> = {
  returns: "return",
  raises: "raise",
  runs: "run",
  crashes: "crash",
  "doesn't": "don't",
};

const verb = (behavior: string, n: number) => {
  const [first, ...rest] = sentence(behavior).split(" ");
  return [n === 1 ? first : (PLURAL[first] ?? first), ...rest].join(" ");
};

export function Home() {
  const { data: index, error } = useIndex();
  const total = (key: "grouped" | "mistakes" | "flagged") =>
    index?.reduce((sum, q) => sum + q[key], 0) ?? 0;

  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">For programming instructors</p>
          <h1>Same failed tests. Different mistakes.</h1>
          <p className="lede">
            Diagnoscope groups failing student submissions by the mistake behind them, shows the
            test that tells each group apart, and drafts feedback for you to review.
          </p>
          <div className="toolbar">
            <Link className="button primary large" to={paths.mistakes(3)}>
              Explore a demo assignment
            </Link>
            <Link className="button large" to="/your-class">
              Use your own assignment
            </Link>
          </div>
        </div>
        <SplitDemo />
      </section>

      <section className="home-section" aria-labelledby="demo-title">
        <div className="section-row">
          <div className="section-head">
            <h2 id="demo-title">Demo assignments</h2>
            <p className="muted">
              From an introductory Python course, with real submissions from the Refactory dataset.
              Your approvals stay in this browser.
            </p>
          </div>
          {index && (
            <dl className="demo-facts" aria-label="Inside the demo dataset">
              <div>
                <dd>{total("grouped").toLocaleString()}</dd>
                <dt>failed submissions</dt>
              </div>
              <div>
                <dd>{total("mistakes")}</dd>
                <dt>mistakes with drafted feedback</dt>
              </div>
              <div>
                <dd>{total("flagged")}</dd>
                <dt>passing submissions flagged</dt>
              </div>
            </dl>
          )}
        </div>
        {error && <p className="notice">The assignments couldn't be loaded: {error}</p>}
        <div className="assignments">
          {index?.map((q) => (
            <AssignmentCard key={q.question} summary={q} start={q.question === 3} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="flow-title">
        <h2 id="flow-title">Who does what</h2>
        <ol className="roles">
          <li>
            <span className="role-who">The model</span>
            proposes test inputs, and drafts a likely cause and feedback for each large group.
          </li>
          <li>
            <span className="role-who">The sandbox</span>
            runs every input on the reference and on every submission. Only tests the reference
            passes, and that split groups apart, are kept.
          </li>
          <li>
            <span className="role-who">You</span>
            read the verified behaviour and the code, edit the feedback, and approve what goes out.
          </li>
        </ol>
        <p>
          <Link to="/about">How it works, and where it falls short</Link>
        </p>
      </section>
    </div>
  );
}

// Question 3 of the demo class as the engine split it: 58 submissions fail the
// four course tests identically, and remove_extras([0]) tells them apart. The
// 48 that raise TypeError are the assignment's first mistake.
const SPLIT = [
  { size: 48, behavior: "E:TypeError" },
  { size: 6, behavior: "V:None" },
  { size: 2, behavior: "V:[0]" },
  { size: 1, behavior: "E:ValueError" },
  { size: 1, behavior: "TIMEOUT" },
];

const SAMPLE = `def remove_extras(lst):
    new_lst = []
    for i in range(len(lst)):
        if lst[i] != new_lst:
            new_lst += lst[i]
    return new_lst`;

function SplitDemo() {
  const [ran, setRan] = useState(false);
  const [picked, setPicked] = useState(0);
  const group = SPLIT[picked];

  return (
    <figure className="demo" aria-labelledby="demo-caption">
      <div className="demo-top">
        <span className="eyebrow">
          Question 3 · <span className="mono">remove_extras()</span>
        </span>
        {ran && (
          <button className="link-button" onClick={() => setRan(false)}>
            Replay
          </button>
        )}
      </div>
      <p id="demo-caption" className="demo-caption">
        {ran ? (
          <>
            One test Diagnoscope added, <span className="call">remove_extras([0])</span>, splits
            them five ways.
          </>
        ) : (
          "58 submissions fail the course's 4 tests in exactly the same way, so an autograder gives them all the same feedback."
        )}
      </p>
      <div className={`demo-bar ${ran ? "ran" : ""}`}>
        {SPLIT.map((g, i) => (
          <button
            key={g.behavior}
            className={`demo-seg ${ran && i === picked ? "picked" : ""}`}
            style={{ flexGrow: ran ? g.size : i === 0 ? 58 : 0 }}
            disabled={!ran}
            tabIndex={ran ? 0 : -1}
            aria-pressed={ran ? i === picked : undefined}
            aria-label={ran ? `${g.size} ${verb(g.behavior, g.size)}` : "58 submissions"}
            onClick={() => setPicked(i)}
          >
            {ran ? (g.size > 3 ? g.size : "") : i === 0 ? "58" : ""}
          </button>
        ))}
      </div>

      {ran ? (
        <>
          <ul className="demo-legend">
            {SPLIT.map((g, i) => (
              <li key={g.behavior}>
                <button aria-pressed={i === picked} onClick={() => setPicked(i)}>
                  <strong>{g.size}</strong> <Behavior value={g.behavior} />
                </button>
              </li>
            ))}
          </ul>
          <div className="demo-detail" aria-live="polite">
            {picked === 0 ? (
              <>
                <p className="demo-title">
                  <code>+=</code> operator with integer
                </p>
                <p className="small muted">
                  48 submissions add an item to their list with <code>+=</code>, and Python can't
                  add an integer to a list. One of them:
                </p>
                <pre className="code">{SAMPLE}</pre>
                <Link to={paths.mistake(3, 0)}>Open this mistake and its feedback</Link>
              </>
            ) : (
              <>
                <p className="demo-title">
                  {group.size} {group.size === 1 ? "submission" : "submissions"}{" "}
                  {verb(group.behavior, group.size)}
                </p>
                <p className="small muted">
                  {group.behavior === "V:[0]"
                    ? "Right for this input, yet they fail the course's tests in the same way as the other 56: a mistake of their own."
                    : "A different mistake from the 48 that raise TypeError, although the course's tests couldn't tell them apart."}
                </p>
                <Link to={paths.evidence(3)}>See every split in question 3</Link>
              </>
            )}
          </div>
        </>
      ) : (
        <div className="demo-run">
          <button className="button primary" onClick={() => setRan(true)}>
            Run <span className="mono">remove_extras([0])</span>
          </button>
          <span className="small muted">a test Diagnoscope added</span>
        </div>
      )}
    </figure>
  );
}
