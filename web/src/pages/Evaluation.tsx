import { useState } from "react";
import { BarChart, LineChart, type Series } from "../components/Charts";
import { plural, score, SOURCE_NAMES } from "../format";
import { METHODS, type MethodId, type MethodResult, type Scores, type Source } from "../types";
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
  ["ambiguous", "Correct attempts split", "too many correct attempts disagree"],
  ["redundant", "Split nothing", "valid, but every group stays whole"],
  ["flagged", "Flagged", "kept; a few correct attempts disagree"],
  ["ok", "Kept", "every correct attempt agrees with the reference"],
] as const;

const resolvedCount = (s: Scores) => (Array.isArray(s.resolved) ? s.resolved.length : s.resolved);

const count = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

export function Evaluation() {
  const data = useData();
  const [scheme, setScheme] = useState<Scheme>("causes");
  const evaluation = data.evaluation;

  if (!evaluation) {
    return (
      <div className="page">
        <p className="empty">This assignment hasn't been evaluated against hand labels yet.</p>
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
        <p className="eyebrow">Question {data.question} · Evaluation</p>
        <h1>Do the groups match what's actually wrong?</h1>
        <p className="lede">
          {plural(evaluation.labeled[scheme], "buggy attempt")} were labeled by hand, without seeing
          any grouping. Each method's groups are scored on pairs of labeled attempts: two attempts
          with the same label should share a group, and two with different labels shouldn't.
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
        <div className="stats">
          <div className="stat">
            <div className="stat-label">Pairwise F1, original tests</div>
            <div className="stat-value">{score(baseline.scores.f1)}</div>
            <div className="stat-note">{baseline.result.groups} groups</div>
          </div>
          <div className="stat">
            <div className="stat-label">Pairwise F1, {METHOD_INFO[engine.id].name}</div>
            <div className="stat-value">{score(engine.scores.f1)}</div>
            <div className="stat-note">
              {engine.result.groups} groups, {plural(engine.result.tests_added, "test")} added
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Mixed groups resolved</div>
            <div className="stat-value">
              {baseline.scores.mixed.length
                ? `${count(resolvedCount(engine.scores))} of ${baseline.scores.mixed.length}`
                : "None to resolve"}
            </div>
            <div className="stat-note">
              {baseline.scores.mixed.length
                ? "large groups holding more than one label"
                : "no large group holds more than one label"}
            </div>
          </div>
        </div>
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
