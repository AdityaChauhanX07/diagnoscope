import { useState } from "react";
import { Link } from "react-router";
import { BarChart, LineChart, type Series } from "../components/Charts";
import { Ticked } from "../components/Title";
import { mistakeTitle, plural, score, SOURCE_NAMES } from "../format";
import {
  METHODS,
  type Cost,
  type HintRating,
  type MethodId,
  type MethodResult,
  type Pattern,
  type RunTime,
  type Scores,
  type Source,
} from "../types";
import { assignmentLabel, paths } from "../paths";
import { useData } from "./QuestionLayout";

type Scheme = "causes" | "labels";

const METHOD_INFO: Record<MethodId, { name: string; detail: string }> = {
  M1: {
    name: "Original tests",
    detail: "The course's tests only, which is what an autograder sees.",
  },
  M2: {
    name: "Code similarity",
    detail: "M1 groups split further by clustering syntax-tree features, to the same group count.",
  },
  M3: {
    name: "Five random tests",
    detail: "M1 plus the first five random inputs that pass validation, with no selection.",
  },
  M4: { name: "Diagnoscope", detail: "LLM, random and mutated inputs, validated and selected." },
  A1: {
    name: "Random inputs only",
    detail: "Diagnoscope's selection with random candidates only.",
  },
  A2: { name: "LLM inputs only", detail: "Diagnoscope's selection with LLM candidates only." },
};

// The engine runs keep their series color everywhere; baselines stay gray.
const COLORS: Partial<Record<MethodId, string>> = {
  M4: "var(--series-m4)",
  A1: "var(--series-a1)",
  A2: "var(--series-a2)",
};

// Validation outcomes in pipeline order, with what each means for the input.
const FATES = [
  ["parse", "Didn't parse", "not a single call with literal arguments"],
  ["spec", "Outside the rules", "breaks the task's input rules"],
  ["duplicate", "Duplicate", "already tried"],
  ["reference", "Reference failed", "the reference raised or timed out"],
  ["ambiguous", "Passing submissions split", "too many passing submissions disagree"],
  ["redundant", "Split nothing", "valid, but every group stays whole"],
  ["flagged", "Flagged", "kept; a few passing submissions disagree"],
  ["ok", "Kept", "every passing submission agrees with the reference"],
] as const;

const resolvedCount = (s: Scores) => (Array.isArray(s.resolved) ? s.resolved.length : s.resolved);

const count = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

const RATINGS = {
  correct: { text: "correct", tone: "good" },
  partly: { text: "partly right", tone: "warning" },
  wrong: { text: "wrong", tone: "critical" },
} as const;

const attempts = (ratings: HintRating[]) => ratings.reduce((sum, r) => sum + r.size, 0);

const total = (t: RunTime) => t.engine + t.patterns;

const duration = (seconds: number) =>
  seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`;

const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export function Evaluation() {
  const data = useData();
  const [scheme, setScheme] = useState<Scheme>("causes");
  const evaluation = data.evaluation;
  const extras = (
    <>
      {data.hintRatings && (
        <HintRatings ratings={data.hintRatings} patterns={data.patterns} question={data.question} />
      )}
      {data.cost && <RunCost cost={data.cost} />}
    </>
  );

  if (!evaluation) {
    if (!data.hintRatings && !data.cost) {
      return (
        <div className="page">
          <p className="empty">This assignment hasn't been evaluated against hand labels yet.</p>
        </div>
      );
    }
    return (
      <div className="page">
        <header className="page-head">
          <p className="eyebrow">{assignmentLabel(data.question)} · Evaluation</p>
          <h1>How good are the drafts, and what does a run cost?</h1>
          <p className="lede">
            This assignment's submissions weren't labeled by hand, so its groups aren't scored here.
          </p>
        </header>
        {extras}
      </div>
    );
  }

  const methods = METHODS.flatMap((id) => {
    const result = evaluation[id];
    return result ? [{ id, result, scores: result.scores[scheme] }] : [];
  });
  const engine = methods.find((m) => m.id === "M4") ?? methods.find((m) => COLORS[m.id]);
  const baseline = methods.find((m) => m.id === "M1");
  const series: Series[] = methods
    .filter((m) => COLORS[m.id] && m.result.f1_by_tests_added)
    .map((m) => ({
      key: m.id,
      label: METHOD_INFO[m.id].name,
      color: COLORS[m.id]!,
      values: m.result.f1_by_tests_added![scheme],
    }));
  const overlapping =
    series.length > 1 &&
    series.every((s) => s.values.every((v, i) => series.every((t) => (t.values[i] ?? v) === v)));

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">{assignmentLabel(data.question)} · Evaluation</p>
        <h1>Do the groups match what's actually wrong?</h1>
        <p className="lede">
          {plural(evaluation.labeled[scheme], "failing submission")} were labeled by hand, without
          seeing any grouping, and each method's groups are scored against those labels.
        </p>
      </header>

      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Score against">
          {(
            [
              ["causes", "Cause codes"],
              ["labels", "Original labels"],
            ] as const
          ).map(([value, text]) => (
            <button key={value} aria-pressed={scheme === value} onClick={() => setScheme(value)}>
              {text}
            </button>
          ))}
        </div>
        <span className="small muted">
          {scheme === "causes"
            ? "Labels recoded by what goes wrong in the code. Written after the first run, so both views are shown."
            : "\u201cCrash\u201d is one label here, so splitting crashes by their cause counts against every method."}
        </span>
      </div>

      {engine && baseline && (
        <Findings
          base={baseline.scores}
          engine={engine.scores}
          random={methods.find((m) => m.id === "M3")?.scores}
          added={engine.result.tests_added}
          labeled={evaluation.labeled[scheme]}
          failing={data.counts.grouped}
        />
      )}

      <section className="card" aria-labelledby="f1">
        <div className="card-head">
          <div>
            <h2 id="f1">Pairwise F1 by method</h2>
            <p className="muted small">
              Higher is better. The line on Five random tests spans five random seeds.
            </p>
          </div>
        </div>
        <BarChart
          label={`Pairwise F1 against ${scheme === "causes" ? "cause codes" : "original labels"}`}
          bars={methods.map(({ id, scores }) => ({
            key: id,
            label: METHOD_INFO[id].name,
            value: scores.f1,
            color: COLORS[id] ?? "var(--neutral-fill)",
            range: scores.f1_range,
            detail: `precision ${score(scores.precision)}, recall ${score(scores.recall)}, ARI ${score(scores.ari)}`,
          }))}
        />
      </section>

      {series.length > 0 && (
        <section className="card" aria-labelledby="by-tests">
          <div className="card-head">
            <div>
              <h2 id="by-tests">F1 as tests are added</h2>
              <p className="muted small">
                Each point adds the next selected test. Zero is the original tests alone.
                {overlapping &&
                  " These runs score the same after every test, so their lines overlap."}
              </p>
            </div>
          </div>
          <LineChart
            series={series}
            label="Pairwise F1 after each added test"
            xLabel="Tests added"
          />
        </section>
      )}

      <section className="card" aria-labelledby="methods">
        <div className="card-head">
          <h2 id="methods">All scores</h2>
        </div>
        <MethodsTable methods={methods} mixed={baseline?.scores.mixed.length ?? 0} />
      </section>

      {engine?.result.candidates && (
        <Candidates result={engine.result} name={METHOD_INFO[engine.id].name} />
      )}

      {extras}
    </div>
  );
}

const moved = (name: string, from: number, to: number) =>
  Math.abs(to - from) < 0.02
    ? `${name} holds at ${score(to)}`
    : `${name} goes from ${score(from)} to ${score(to)}`;

/** The evaluation in a few sentences, worded from the scores so that a loss
 * reads as plainly as a gain. */
function Findings({
  base,
  engine,
  random,
  added,
  labeled,
  failing,
}: {
  base: Scores;
  engine: Scores;
  random?: Scores;
  added: number;
  labeled: number;
  failing: number;
}) {
  const purer = engine.precision - base.precision >= 0.02;
  const spread = base.recall - engine.recall >= 0.02;
  let reading = "";
  if (purer && spread) {
    reading =
      "The added tests separate different mistakes, but they also split submissions the labels count as one, and here that costs more than it gains.";
  } else if (purer) {
    reading = "The added tests mostly split groups that held different mistakes.";
  } else if (spread) {
    reading = "The added tests mostly split submissions the labels count as one mistake.";
  }
  const mixed = base.mixed.length;
  const pairs = (labeled * (labeled - 1)) / 2;
  return (
    <section className="findings" aria-labelledby="findings">
      <h2 id="findings" className="cause-label">
        What this shows
      </h2>
      <p>
        With the course's tests alone, the groups score <strong>{score(base.f1)}</strong> pairwise
        F1. With Diagnoscope's {plural(added, "added test")} they score{" "}
        <strong>{score(engine.f1)}</strong>. {moved("Precision", base.precision, engine.precision)}{" "}
        and {moved("recall", base.recall, engine.recall)}. {reading}
      </p>
      <p>
        {mixed > 0
          ? `Of the ${plural(mixed, "large group")} that held more than one label, ${count(resolvedCount(engine))} ${resolvedCount(engine) === 1 ? "is" : "are"} now split by label. `
          : "No large group held more than one label to begin with. "}
        {random &&
          `Five random tests score ${score(random.f1)}${random.f1_range ? ` (${score(random.f1_range[0])} to ${score(random.f1_range[1])} across seeds)` : ""}. `}
        These come from {labeled} of {failing.toLocaleString()} failing submissions, labeled by one
        person, so treat gaps of a few hundredths as noise.
      </p>
      <details className="explain">
        <summary>How pairwise F1 works</summary>
        <p>
          The {labeled} labeled submissions make {pairs.toLocaleString()} pairs. Precision is the
          share of pairs a method puts in one group that also share a label. Recall is the share of
          pairs sharing a label that the method puts in one group. F1 is their harmonic mean: 1
          means the groups match the labels exactly. ARI, in the table below, is a similar score
          corrected for chance, where 0 is what a random grouping gets.
        </p>
      </details>
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function MethodsTable({
  methods,
  mixed,
}: {
  methods: { id: MethodId; result: MethodResult; scores: Scores }[];
  mixed: number;
}) {
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>Method</th>
            <th className="num">Tests added</th>
            <th className="num">Groups</th>
            <th className="num">Precision</th>
            <th className="num">Recall</th>
            <th className="num">F1</th>
            <th className="num">ARI</th>
            <th className="num">Mixed resolved</th>
          </tr>
        </thead>
        <tbody>
          {methods.map(({ id, result, scores }) => (
            <tr key={id} className={id === "M4" ? "highlight" : ""}>
              <td>
                <strong>{METHOD_INFO[id].name}</strong>
                <div className="small muted">{METHOD_INFO[id].detail}</div>
              </td>
              <td className="num">{result.tests_added}</td>
              <td className="num">{count(result.groups)}</td>
              <td className="num">{score(scores.precision)}</td>
              <td className="num">{score(scores.recall)}</td>
              <td className="num">{score(scores.f1)}</td>
              <td className="num">{score(scores.ari)}</td>
              <td className="num">
                {mixed ? `${count(resolvedCount(scores))} of ${mixed}` : "n/a"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Candidates({ result, name }: { result: MethodResult; name: string }) {
  const sources = Object.entries(result.candidates!);
  const picked = result.selected_from ?? {};
  const fates = FATES.filter(([key]) => sources.some(([, counts]) => counts[key]));
  return (
    <section className="card" aria-labelledby="candidates">
      <div className="card-head">
        <div>
          <h2 id="candidates">What happened to the candidate inputs</h2>
          <p className="muted small">
            {name} run. Every input goes through these checks in order, and only kept or flagged
            inputs can be selected.
          </p>
        </div>
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Source</th>
              <th className="num">Proposed</th>
              {fates.map(([key, text]) => (
                <th key={key} className="num">
                  {text}
                </th>
              ))}
              <th className="num">Selected</th>
            </tr>
          </thead>
          <tbody>
            {sources.map(([source, counts]) => (
              <tr key={source}>
                <td>{SOURCE_NAMES[source as Source] ?? source}</td>
                <td className="num">{Object.values(counts).reduce((a, b) => a + b, 0)}</td>
                {fates.map(([key]) => (
                  <td key={key} className="num">
                    {counts[key] ?? 0}
                  </td>
                ))}
                <td className="num">{picked[source as Source] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="fate-notes small muted">
        {fates.map(([key, text, note]) => (
          <div key={key}>
            <dt>{text}</dt>
            <dd>{note}</dd>
          </div>
        ))}
      </dl>
      <p className="small muted">Stopped: {result.stop_reason}.</p>
    </section>
  );
}

function HintRatings({
  ratings,
  patterns,
  question,
}: {
  ratings: HintRating[];
  patterns: Pattern[];
  question: number;
}) {
  const byGroup = new Map(patterns.map((p) => [p.group, p]));
  const drafted = patterns.filter((p) => p.likely_cause).length;
  const rated = (rating: HintRating["rating"]) => ratings.filter((r) => r.rating === rating);
  const correct = rated("correct");
  return (
    <section className="card" aria-labelledby="hints">
      <div className="card-head">
        <div>
          <h2 id="hints">Drafted hints, rated by hand</h2>
          <p className="muted small">
            {ratings.length === drafted
              ? "Every drafted group."
              : `The ${ratings.length} largest of ${drafted} drafted groups.`}{" "}
            One rater read each drafted cause and hint next to two of the group's submissions and
            their hand labels.
          </p>
        </div>
      </div>
      <div className="stats">
        <Stat
          label="Rated correct"
          value={`${correct.length} of ${ratings.length}`}
          note={`${rated("partly").length} partly right, ${rated("wrong").length} wrong`}
        />
        <Stat
          label="Submissions under a correct hint"
          value={`${attempts(correct)} of ${attempts(ratings)}`}
          note="in the rated groups"
        />
      </div>
      <ul className="ratings">
        {ratings.map((r) => {
          const pattern = byGroup.get(r.group);
          const cause = pattern?.likely_cause;
          return (
            <li key={r.group}>
              <div className="toolbar">
                <Link to={paths.mistake(question, r.group)}>
                  {pattern ? <Ticked text={mistakeTitle(pattern)} /> : `Group ${r.group}`}
                </Link>
                <span className="badge">{plural(r.size, "submission")}</span>
                <span className={`badge ${RATINGS[r.rating].tone}`}>{RATINGS[r.rating].text}</span>
              </div>
              {cause && (
                <p className="small">
                  <span className="muted">Drafted cause: </span>
                  {cause}
                </p>
              )}
              {r.note && <p className="small muted">Rater's note: {r.note}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RunCost({ cost }: { cost: Cost }) {
  const calls = Object.values(cost.calls).reduce((a, b) => a + b, 0);
  return (
    <section className="card" aria-labelledby="cost">
      <div className="card-head">
        <div>
          <h2 id="cost">What a run costs</h2>
          <p className="muted small">
            Every Gemini call in a full run: proposing inputs, then drafting each group's cause and
            hint. Measured {DATE.format(new Date(cost.measured))} at list prices.
          </p>
        </div>
      </div>
      <div className="stats">
        <Stat
          label="Gemini cost"
          value={`$${cost.usd.toFixed(2)}`}
          note={`${plural(calls, "call")}${cost.estimated ? ", estimated" : ""}`}
        />
        <Stat
          label="Run with nothing cached"
          value={cost.seconds ? duration(total(cost.seconds)) : "Not measured"}
          note={
            cost.seconds
              ? "almost all of it waiting on Gemini"
              : "skipped to save the daily free quota"
          }
        />
        {cost.cachedSeconds && (
          <Stat
            label="Rerun from the cache"
            value={duration(total(cost.cachedSeconds))}
            note="same results, no calls"
          />
        )}
      </div>
      <ul className="cost-notes small muted">
        {Object.entries(cost.calls).map(([model, n]) => {
          const price = cost.prices[model];
          return (
            <li key={model}>
              <code>{model}</code>: {plural(n, "call")}, ${price.input.toFixed(2)} per million input
              tokens and ${price.output.toFixed(2)} per million output tokens, thinking included
            </li>
          );
        })}
      </ul>
      {cost.estimated && (
        <p className="small muted">
          Estimated from the size of this assignment's cached replies, using the tokens per
          character measured on the uncached runs.
        </p>
      )}
    </section>
  );
}
