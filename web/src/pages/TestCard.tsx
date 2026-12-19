import { useState } from "react";
import { Link, useParams } from "react-router";
import { nodeMembers } from "../attempts";
import { Behavior, Check, Diff, Verdict, Warn } from "../components/Behavior";
import { Arrow, PagerLink } from "../components/Pager";
import { Ticked } from "../components/Title";
import { mistakeTitle, plural, SOURCE_NAMES } from "../format";
import { assignmentLabel, paths } from "../paths";
import type { Pattern, QuestionData, SplitNode } from "../types";
import { useData } from "./QuestionLayout";

// The largest splits carry the story; the rest wait behind a button.
const SHOWN_SPLITS = 3;

export function TestCard() {
  const data = useData();
  const q = data.question;
  const round = Number(useParams().round);
  const test = data.added.find((t) => t.round === round);

  if (!test) {
    return (
      <div className="page">
        <div className="empty">
          <h2>No test {round}</h2>
          <p className="muted">
            Diagnoscope added {plural(data.added.length, "test")} to this assignment.{" "}
            <Link to={paths.evidence(q)}>Back to the split view</Link>
          </p>
        </div>
      </div>
    );
  }

  const expected = data.tests[data.counts.originalTests + round - 1].expected;
  const before = data.nodes.filter((n) => n.round === round - 1);
  const after = data.nodes.filter((n) => n.round === round);
  const splits = before
    .map((parent) => ({
      parent,
      children: after.filter((n) => n.parent === parent.id).sort((a, b) => b.size - a.size),
    }))
    .filter((s) => s.children.length > 1)
    .sort((a, b) => b.parent.size - a.parent.size);
  const tangled = splits.reduce((sum, s) => sum + s.parent.size, 0);
  const prev = data.added.find((t) => t.round === round - 1);
  const next = data.added.find((t) => t.round === round + 1);
  const leadsTo = finalMistakes(data);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? splits : splits.slice(0, SHOWN_SPLITS);

  return (
    <div className="page">
      <nav className="page-nav" aria-label="Added tests">
        <ol className="crumbs">
          <li>
            <Link to={paths.mistakes(q)}>{assignmentLabel(q)}</Link>
          </li>
          <li>
            <Link to={paths.evidence(q)}>Group splits</Link>
          </li>
          <li aria-current="page">
            Test {round} of {data.added.length}
          </li>
        </ol>
        <span className="pager">
          <PagerLink to={prev && paths.test(q, prev.round)} label="Previous test">
            <Arrow left />
          </PagerLink>
          <PagerLink to={next && paths.test(q, next.round)} label="Next test">
            <Arrow />
          </PagerLink>
        </span>
      </nav>

      <header className="test-head">
        <p className="eyebrow">Added test {round}</p>
        <h1 className="mono test-title">{test.call}</h1>
        <p className="test-expected">
          <span className="cause-label">Expected</span>
          <Behavior value={expected} />
          <span className="muted small">returned by the reference solution</span>
        </p>
      </header>

      <section className="cause" aria-labelledby="why">
        <h2 id="why" className="cause-label">
          Why this test matters
        </h2>
        <p>
          Before it, {plural(tangled, "submission")} in {plural(splits.length, "group")} gave the
          same result on every test, so nothing told their mistakes apart. This input does, and the
          class goes from {before.length} groups to {after.length}.
          {test.status !== "ok" && (
            <>
              {" "}
              {plural(test.disagree ?? 0, "submission")} marked correct also disagree with the
              reference here, and are <Link to={paths.flagged(q)}>flagged for a look</Link>.
            </>
          )}
        </p>
      </section>

      <section className="grid" aria-labelledby="split-groups">
        <h2 id="split-groups">What it separates</h2>
        <div className="split-cards">
          {shown.map(({ parent, children }) => (
            <div key={parent.id} className="card">
              <div className="card-head">
                <h3>
                  {plural(parent.size, "submission")} that matched until now, split{" "}
                  {children.length} ways
                </h3>
                <Link
                  className="button small"
                  to={`${paths.compare(q)}?a=${nodeMembers(data, children[0])[0]}&b=${nodeMembers(data, children[1])[0]}`}
                >
                  Compare two
                </Link>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th className="num">Submissions</th>
                    <th>Return</th>
                    <th>Ends up in</th>
                  </tr>
                </thead>
                <tbody>
                  {children.map((child) => {
                    const got = child.signature.at(-1)!;
                    const mistakes = leadsTo(child);
                    return (
                      <tr key={child.id}>
                        <td className="num">{child.size}</td>
                        <td>
                          <span className="behavior-compare">
                            <Diff value={got} against={expected} />
                            <Verdict match={got === expected} />
                          </span>
                        </td>
                        <td>
                          <div className="leads-to">
                            {mistakes.length ? (
                              mistakes.slice(0, 2).map((p) => (
                                <Link key={p.group} to={paths.mistake(q, p.group)}>
                                  <Ticked text={mistakeTitle(p)} />
                                </Link>
                              ))
                            ) : (
                              <span className="muted">Not drafted</span>
                            )}
                            {mistakes.length > 2 && (
                              <span className="muted">and {mistakes.length - 2} more</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        {splits.length > SHOWN_SPLITS && (
          <button className="button show-more" onClick={() => setShowAll(!showAll)}>
            {showAll
              ? "Show only the largest"
              : `Show ${plural(splits.length - SHOWN_SPLITS, "more group")} it split`}
          </button>
        )}
      </section>

      <details className="disclosure">
        <summary>How it was chosen and checked</summary>
        <dl className="test-facts">
          <div>
            <dt>Proposed by</dt>
            <dd>
              {SOURCE_NAMES[test.source]}
              {test.source === "llm" && <span className="muted"> ({data.model})</span>}
            </dd>
          </div>
          <div>
            <dt>Pairs separated</dt>
            <dd>{test.separated.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Groups split</dt>
            <dd>
              {splits.length} of {before.length}
            </dd>
          </div>
        </dl>
        <p className="muted small">
          Of the inputs that passed the checks below in round {round}, this one scored highest: it
          separates the most pairs of submissions that still shared a group, less a penalty for
          leaving groups of one or two.
        </p>
        <ul className="checks">
          <li>
            <Check />
            <span>
              Parses as one call to {data.function}() with literal arguments, so it can't run
              anything else.
            </span>
          </li>
          <li>
            <Check />
            <span>Within the task's input rules, which are written by hand, not by the model.</span>
          </li>
          <li>
            <Check />
            <span>
              The expected output comes from running the reference solution, never from the model.
            </span>
          </li>
          {test.status === "ok" ? (
            <li>
              <Check />
              <span>
                All {data.counts.correct.toLocaleString()} submissions marked correct agree with the
                reference.
              </span>
            </li>
          ) : (
            <li className="warn">
              <Warn />
              <span>
                {test.disagree} of {data.counts.correct.toLocaleString()} submissions marked correct
                disagree with the reference. The test is kept, and those submissions are{" "}
                <Link to={paths.flagged(q)}>flagged</Link>.
              </span>
            </li>
          )}
        </ul>
      </details>
    </div>
  );
}

/** The drafted mistakes each node's submissions end up in, largest first. */
function finalMistakes(data: QuestionData) {
  const last = Math.max(...data.nodes.map((n) => n.round));
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const drafted = new Map(data.patterns.filter((p) => p.likely_cause).map((p) => [p.group, p]));
  const under = new Map<string, Pattern[]>();
  for (const leaf of data.nodes) {
    const p = leaf.round === last ? drafted.get(leaf.group) : undefined;
    if (!p) continue;
    for (let n: SplitNode | undefined = leaf; n; n = n.parent ? byId.get(n.parent) : undefined) {
      under.set(n.id, [...(under.get(n.id) ?? []), p]);
    }
  }
  return (node: SplitNode) => (under.get(node.id) ?? []).sort((a, b) => b.size - a.size);
}
