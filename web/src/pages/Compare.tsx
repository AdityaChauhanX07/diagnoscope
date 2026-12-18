import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { finalGroups, splitPairs } from "../attempts";
import { Behavior, Diff, Verdict } from "../components/Behavior";
import { Code } from "../components/Code";
import { Ticked } from "../components/Title";
import { mistakeTitle, plural, sentence } from "../format";
import type { Pattern, QuestionData } from "../types";
import { assignmentLabel, paths } from "../paths";
import { useData } from "./QuestionLayout";

// Option text can't hold markup, so titles drop their backticks there.
const groupName = (g: Pattern) =>
  g.likely_cause ? mistakeTitle(g).replaceAll("`", "") : `Undrafted group ${g.group}`;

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
    setParams({ a: a ?? "", b: b ?? "", [side]: id }, { replace: true });
  };
  const nextPair = () => {
    const pair = pairs[(pairIndex + 1) % pairs.length];
    setParams({ a: pair.a, b: pair.b }, { replace: true });
  };

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">{assignmentLabel(data.question)} · Compare submissions</p>
        <h1>Compare two submissions</h1>
        <p className="lede">
          See what two submissions return on every test, and the first test that tells them apart.
        </p>
      </header>

      <div className="card compare-pickers">
        <Picker side="A" value={a} data={data} onChange={(id) => choose("a", id)} />
        <button
          className="icon-button swap"
          onClick={() => setParams({ a: b ?? "", b: a ?? "" }, { replace: true })}
          aria-label="Swap A and B"
          title="Swap A and B"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <Picker side="B" value={b} data={data} onChange={(id) => choose("b", id)} />
        {pairs.length > 0 && (
          <div className="compare-actions">
            <button className="button" onClick={nextPair}>
              Show an interesting pair
            </button>
            <span className="small muted">
              {pairIndex >= 0 ? `Pair ${pairIndex + 1} of ${pairs.length}: ` : ""}
              submissions the course's tests can't tell apart but an added test can
            </span>
          </div>
        )}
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
  side,
  value,
  data,
  onChange,
}: {
  side: "A" | "B";
  value?: string;
  data: QuestionData;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const sorted = useMemo(
    () => [...data.patterns].sort((x, y) => y.size - x.size || x.group - y.group),
    [data.patterns],
  );
  const hits = matching(sorted, query);
  // A swap or a suggested pair can pick something the filter hides; list it anyway.
  const current = sorted.find((g) => g.members.includes(value ?? ""));
  const shown =
    current && !hits.some((g) => g.members.includes(value ?? "")) ? [current, ...hits] : hits;
  const id = `pick-${side}`;

  const filter = (text: string) => {
    setQuery(text);
    // The select can't show a value it no longer lists, so move to the first match.
    const hits = matching(sorted, text);
    if (hits.length && !hits.some((g) => g.members.includes(value ?? ""))) {
      onChange(hits[0].members[0]);
    }
  };

  return (
    <div className="picker">
      <label className="field-label" htmlFor={id}>
        Submission {side}
      </label>
      <input
        type="search"
        className="input"
        placeholder="Filter by mistake or ID"
        aria-label={`Filter the submissions for ${side}`}
        value={query}
        onChange={(e) => filter(e.target.value)}
      />
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {shown.map((g) => (
          <optgroup key={g.group} label={`${groupName(g)} (${g.size})`}>
            {g.members.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {query.trim() && !hits.length && <p className="small muted">Nothing matches “{query}”.</p>}
    </div>
  );
}

/** Groups whose mistake matches the query, or failing that, the members whose ID does. */
function matching(groups: Pattern[], query: string): Pattern[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return groups;
  return groups.flatMap((g) => {
    if (groupName(g).toLowerCase().includes(needle)) return [g];
    const members = g.members.filter((m) => m.toLowerCase().includes(needle));
    return members.length ? [{ ...g, members }] : [];
  });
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
  else {
    const apart = (
      <>
        A {sentence(sigA[first])}, B {sentence(sigB[first])}.
      </>
    );
    if (first < original) {
      summary = (
        <>
          The course's own tests already tell these two apart. On{" "}
          <code>{data.tests[first].call}</code>, {apart}
        </>
      );
    } else {
      const round = first - original + 1;
      summary = (
        <>
          Same result on all {original} course tests, so an autograder sends both the same feedback.{" "}
          <Link to={paths.test(data.question, round)}>
            Added test {round}, <code>{data.tests[first].call}</code>
          </Link>
          , tells them apart: {apart}
        </>
      );
    }
  }

  return (
    <section className="card" aria-labelledby="compare-tests">
      <div className="card-head">
        <div>
          <h2 id="compare-tests">What each returns</h2>
          <p className="compare-summary">{summary}</p>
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
                <tr key={test.call} className={i === first ? "highlight" : ""}>
                  <td>
                    <span className="call">{test.call}</span>
                    <div className="small muted">
                      {test.original ? "course test" : `added test ${i - original + 1}`}
                      {i === first && <span className="badge accent apart">tells them apart</span>}
                      {apart && i !== first && <span className="apart-later">also differs</span>}
                    </div>
                  </td>
                  <td>
                    <Behavior value={test.expected} />
                  </td>
                  {[sigA[i], sigB[i]].map((got, side) => (
                    <td key={side}>
                      <div className="behavior-compare">
                        <Diff value={got} against={test.expected} />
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
      <p className="small muted">
        <mark className="diff-key">Marked</mark> items differ from the reference's at the same
        place.
      </p>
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
      <div className="side-head">
        <h2 className="mono">
          {label} · {id}
        </h2>
        <p className="small">
          {group.likely_cause ? (
            <Link to={paths.mistake(data.question, group.group)}>
              <Ticked text={mistakeTitle(group)} />
            </Link>
          ) : (
            <span className="muted">Undrafted group {group.group}</span>
          )}
          <span className="muted"> · {plural(group.size, "submission")}</span>
        </p>
      </div>
      <Code source={data.sources[id]} />
    </section>
  );
}
