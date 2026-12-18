import { useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router";
import { AssignmentCard } from "../components/AssignmentCard";
import {
  openResults,
  openSample,
  removeClass,
  ResultsError,
  summarize,
  useLocalClass,
} from "../local";
import { paths, YOUR_CLASS } from "../paths";
import type { QuestionData } from "../types";

const REPO = "https://github.com/AdityaChauhanX07/slay_hacks26";

const INSTALL = `git clone ${REPO} diagnoscope
cd diagnoscope
python -m venv .venv
source .venv/bin/activate
pip install -e .`;

const FOLDER = `my-class/
  task.md        the title on the first line, then the task
  reference.py   a working solution
  tests.txt      one call per line, e.g. top_k([3, 1, 2], 2)
  submissions/   one .py file per student
  rules.py       optional: which inputs are fair to test with`;

const EXAMPLE = `python scripts/download_data.py
python scripts/make_example_class.py 5 examples/top-k`;

const RUN = `export GEMINI_API_KEY=your-key
python scripts/run_class.py my-class`;

export function YourClass() {
  const local = useLocalClass();
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = async (open: () => Promise<void>) => {
    setError(undefined);
    try {
      await open();
      navigate(paths.mistakes(YOUR_CLASS));
    } catch (err) {
      setError(err instanceof ResultsError ? err.message : `The file couldn't be saved: ${err}`);
    }
    if (input.current) input.current.value = "";
  };
  const pick = (file: File | undefined) => file && load(() => openResults(file));

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      pick(e.dataTransfer.files[0]);
    },
  };

  return (
    <div className="page your-class">
      <header className="page-head">
        <p className="eyebrow">Your own assignment</p>
        <h1>Use Diagnoscope on your class</h1>
        <p className="lede">
          Diagnoscope runs on your computer and writes one results file. You open that file here to
          review it.
        </p>
      </header>

      {local && (
        <section className="section" aria-labelledby="opened">
          <div className="section-title">
            <h2 id="opened">Open in this browser</h2>
          </div>
          <div className="assignments">
            <AssignmentCard summary={summarize(local)} id={local.id} />
            <div className="opened-actions">
              <p className="small muted">
                Approved feedback is kept with this class until you remove it. Opening another file
                replaces it.
              </p>
              <RemoveButton data={local} />
            </div>
          </div>
        </section>
      )}

      <section className="options" aria-label="Ways to start">
        <div className={`option dropzone ${dragging ? "dragging" : ""}`} {...drop}>
          <h2>I have a results file</h2>
          <p className="small muted">
            The <span className="mono">diagnoscope.json</span> that run_class.py wrote. Drop it here
            or pick it.
          </p>
          <label className="button primary">
            Open results file
            <input
              ref={input}
              type="file"
              accept=".json,application/json"
              className="visually-hidden"
              onChange={(e) => pick(e.target.files?.[0])}
            />
          </label>
        </div>
        <div className="option">
          <h2>I want to analyse an assignment</h2>
          <p className="small muted">
            Install Diagnoscope once; after that, each assignment is a folder and one command.
          </p>
          <a className="button" href="#setup">
            Read the setup guide
          </a>
        </div>
        <div className="option">
          <h2>I want to try the review first</h2>
          <p className="small muted">
            Results for a Top-K assignment, made from question 5 of the dataset with the same
            command.
          </p>
          <button className="button" onClick={() => load(openSample)}>
            Open the sample results
          </button>
        </div>
      </section>
      {error && (
        <p className="notice critical" role="alert">
          {error}
        </p>
      )}

      <section className="section privacy" aria-labelledby="privacy">
        <div className="section-title">
          <h2 id="privacy">Where student code goes</h2>
        </div>
        <ul className="facts">
          <li>
            <strong>Results stay in this browser.</strong> The file is read here and kept in this
            browser's storage with your approvals. Nothing is uploaded or synced to other devices,
            and clearing the site's data erases it.
          </li>
          <li>
            <strong>Submissions run on your computer,</strong> in a Docker container with no network
            access, memory and time limits.
          </li>
          <li>
            <strong>Gemini sees a few samples.</strong> Proposing tests and drafting feedback sends
            the task, the reference solution, the test results and up to three submissions from each
            large group, with comments removed, to Google's Gemini API. With{" "}
            <span className="mono">--no-llm</span> nothing is sent: submissions are still grouped
            and split, but get no likely cause or drafted feedback.
          </li>
        </ul>
      </section>

      <section className="section" id="setup" aria-labelledby="setup-title">
        <div className="section-title">
          <h2 id="setup-title">Setup guide</h2>
        </div>
        <ol className="guide">
          <li>
            <h3>Check what you need</h3>
            <p className="small muted">
              Python 3.11 or newer, Git, and Docker, running. A Gemini API key from Google AI
              Studio, unless you run with <span className="mono">--no-llm</span>.
            </p>
          </li>
          <li>
            <h3>Install Diagnoscope</h3>
            <Command text={INSTALL} />
            <p className="small muted">
              On Windows, activate with <span className="mono">.venv\Scripts\activate</span>{" "}
              instead.
            </p>
          </li>
          <li>
            <h3>Put the assignment in a folder</h3>
            <pre className="code folder">{FOLDER}</pre>
            <p className="small muted">
              No assignment at hand? These write the Top-K class the sample came from into{" "}
              <span className="mono">examples/top-k</span>:
            </p>
            <Command text={EXAMPLE} />
          </li>
          <li>
            <h3>Run it</h3>
            <Command text={RUN} />
            <p className="small muted">
              A few minutes for a few hundred submissions; the first run also builds the sandbox
              image. In PowerShell, set the key with{" "}
              <span className="mono">$env:GEMINI_API_KEY="your-key"</span>.
            </p>
          </li>
          <li>
            <h3>Open the results</h3>
            <p className="small muted">
              The run writes <span className="mono">my-class/diagnoscope.json</span>. Open it at the
              top of this page.
            </p>
          </li>
        </ol>
      </section>

      <section className="section" aria-labelledby="trouble">
        <div className="section-title">
          <h2 id="trouble">If something goes wrong</h2>
        </div>
        <dl className="faq">
          <div>
            <dt>Cannot connect to the Docker daemon</dt>
            <dd>
              Start Docker Desktop, or the Docker service, and run the command again.{" "}
              <span className="mono">--local</span> runs submissions without the container; use it
              only for code you trust.
            </dd>
          </div>
          <div>
            <dt>The run stops for a while on 429 errors</dt>
            <dd>
              Gemini's free tier limits requests per minute, so Diagnoscope waits and retries.
              Replies are cached: a second run asks nothing it has asked before.
            </dd>
          </div>
          <div>
            <dt>The file isn't accepted</dt>
            <dd>
              Open <span className="mono">diagnoscope.json</span> from the assignment folder, not a
              file from its <span className="mono">.diagnoscope</span> folder.
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

/** A shell command, with a button that copies it. */
function Command({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  return (
    <div className="code-wrap command">
      <pre className="code">{text}</pre>
      <button className="button small copy" onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function RemoveButton({ data }: { data: QuestionData }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className="button" onClick={() => setAsking(true)}>
        Remove from this browser
      </button>
    );
  }
  return (
    <div className="toolbar">
      <span className="small">Remove the class and its approved feedback?</span>
      <button className="button danger" onClick={() => removeClass(data)}>
        Remove
      </button>
      <button className="button" onClick={() => setAsking(false)}>
        Keep
      </button>
    </div>
  );
}
