import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { finalGroups, splitPairs } from "../attempts";
import { Behavior, Verdict } from "../components/Behavior";
import { Code } from "../components/Code";
import { plural } from "../format";
import type { Pattern, QuestionData } from "../types";
import { assignmentLabel, paths } from "../paths";
import { useData } from "./QuestionLayout";

export function Compare() {
  const data = useData();
  const [params, setParams] = useSearchParams();
  const groups = useMemo(() => finalGroups(data), [data]);
  const pairs = useMemo(() => splitPairs(data), [data]);

  const a = params.get("a") ?? pairs[0]?.a;
  const b = params.get("b") ?? pairs[0]?.b;
  const groupA = a ? groups.get(a) : undefined;
  const groupB = b ? groups.get(b) : undefined;
  const pairIndex = pairs.findIndex((p) => p.a === a && p.b === b);

  const choose = (side: "a" | "b", id: string) => {
    const next = { a: a ?? "", b: b ?? "", [side]: id };
    setParams(next, { replace: true });
  };
  const showPair = (i: number) => {
    const pair = pairs[(i + pairs.length) % pairs.length];
    setParams({ a: pair.a, b: pair.b }, { replace: true });
  };

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">{assignmentLabel(data.question)} · Compare</p>
        <h1>Same failed tests, different mistakes</h1>
        <p className="lede">
          Pick two submissions to see what each returns on every test. Submissions that fail the
          course's tests in exactly the same way get the same autograder feedback, even when their
          bugs differ.
        </p>
      </header>

      <div className="card compare-pickers">
        <Picker
          label="Submission A"
          value={a}
          groups={data.patterns}
          onChange={(id) => choose("a", id)}
        />
        <Picker
          label="Submission B"
          value={b}
          groups={data.patterns}
          onChange={(id) => choose("b", id)}
        />
        <div className="compare-actions">
          <span className="small muted">Pairs that an added test split</span>
          <div className="toolbar">
            <button className="button" onClick={() => showPair(pairIndex - 1)}>
              Previous pair
            </button>
            <button className="button" onClick={() => showPair(pairIndex + 1)}>
              Next pair
            </button>
          </div>
        </div>
      </div>

      {a && b && groupA && groupB && (
        <>
          <Verdicts data={data} a={a} b={b} sigA={groupA.signature} sigB={groupB.signature} />
          <div className="compare-code">
            <Side data={data} label="A" id={a} group={groupA} />
            <Side data={data} label="B" id={b} group={groupB} />
          </div>
        </>
      )}
    </div>
  );
}

function Picker({
  label,
  value,
  groups,
  onChange,
}: {
  label: string;
  value?: string;
  groups: Pattern[];
  onChange: (id: string) => void;
}) {
  const id = `pick-${label.at(-1)}`;
  return (
    <div className="picker">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {[...groups]
          .sort((x, y) => y.size - x.size || x.group - y.group)
          .map((g) => (
            <optgroup key={g.group} label={`Group ${g.group} · ${plural(g.size, "submission")}`}>
              {g.members.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </optgroup>
          ))}
      </select>
    </div>
  );
}

function Verdicts({
  data,
  a,
  b,
  sigA,
  sigB,
}: {
  data: QuestionData;
  a: string;
  b: string;
  sigA: string[];
  sigB: string[];
}) {
  const original = data.counts.originalTests;
  const first = sigA.findIndex((x, i) => x !== sigB[i]);
  let summary;
  if (a === b) summary = "That's the same submission twice. Pick another for B.";
  else if (first < 0)
    summary =
      "These two behave the same on every test, including the added ones, so they share a group.";
  else if (first < original) summary = "The course's own tests already tell these two apart.";
  else {
    const round = first - original + 1;
    summary = (
      <>
        On the course's {original} tests these two return exactly the same thing, so an autograder
        sends them the same feedback.{" "}
        <Link to={paths.test(data.question, round)}>Test {round}</Link> tells them apart.
      </>
    );
  }

  return (
    <section className="card" aria-labelledby="compare-tests">
      <div className="card-head">
        <div>
          <h2 id="compare-tests">What each returns</h2>
          <p className="muted small">{summary}</p>
        </div>
      </div>
      <div className="table-scroll">
        <table className="table compare-table">
          <thead>
            <tr>
              <th>Test</th>
              <th>Reference</th>
              <th>A · {a}</th>
              <th>B · {b}</th>
            </tr>
          </thead>
          <tbody>
            {data.tests.map((test, i) => {
              const apart = sigA[i] !== sigB[i];
              return (
                <tr key={test.call} className={apart ? "highlight" : ""}>
                  <td>
                    <span className="call">{test.call}</span>
                    <div className="small muted">
                      {test.original ? "course test" : `added test ${i - original + 1}`}
                      {apart && i === first && (
                        <span className="badge accent apart">tells them apart</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <Behavior value={test.expected} />
                  </td>
                  {[sigA[i], sigB[i]].map((got, side) => (
                    <td key={side}>
                      <div className="behavior-compare">
                        <Behavior value={got} />
                        <Verdict match={got === test.expected} />
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Side({
  data,
  label,
  id,
  group,
}: {
  data: QuestionData;
  label: string;
  id: string;
  group: Pattern;
}) {
  return (
    <section className="card" aria-label={`Submission ${label}`}>
      <div className="card-head">
        <h2 className="mono">
          {label} · {id}
        </h2>
        <span className="small muted">
          {group.likely_cause ? (
            <Link to={paths.mistake(data.question, group.group)}>Group {group.group}</Link>
          ) : (
            `Group ${group.group}`
          )}{" "}
          · {plural(group.size, "submission")}
        </span>
      </div>
      <Code source={data.sources[id]} />
    </section>
  );
}
