import { Link, useParams } from "react-router";
import { nodeMembers } from "../attempts";
import { Behavior, TestStatus, Verdict } from "../components/Behavior";
import { plural, SOURCE_NAMES } from "../format";
import { useData } from "./QuestionLayout";

export function TestCard() {
  const data = useData();
  const round = Number(useParams().round);
  const test = data.added.find((t) => t.round === round);

  if (!test) {
    return (
      <div className="page">
        <div className="empty">
          <h2>No test {round}</h2>
          <p className="muted">
            Diagnoscope added {plural(data.added.length, "test")} to this assignment.{" "}
            <Link to={`/q/${data.question}`}>Back to the split view</Link>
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
  const prev = data.added.find((t) => t.round === round - 1);
  const next = data.added.find((t) => t.round === round + 1);

  return (
    <div className="page">
      <nav className="crumbs small" aria-label="Breadcrumb">
        <Link to={`/q/${data.question}`}>Split view</Link> / Test {round}
      </nav>
      <header className="page-head">
        <p className="eyebrow">
          Test {round} of {data.added.length}
        </p>
        <h1 className="mono test-title">{test.call}</h1>
        <p className="lede">
          The reference returns <Behavior value={expected} />. Of the inputs that survived
          validation in round {round}, this one separated the most pairs of attempts that still
          shared a group.
        </p>
      </header>

      <div className="stats">
        <div className="stat">
          <div className="stat-label">Proposed by</div>
          <div className="stat-value">{SOURCE_NAMES[test.source]}</div>
          <div className="stat-note">
            {test.source === "llm" ? data.model : "no model involved"}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Pairs separated</div>
          <div className="stat-value">{test.separated.toLocaleString()}</div>
          <div className="stat-note">pairs that shared a group before</div>
        </div>
        <div className="stat">
          <div className="stat-label">Groups split</div>
          <div className="stat-value">{splits.length}</div>
          <div className="stat-note">of {before.length} before this test</div>
        </div>
      </div>

      <div className="toolbar">
        <TestStatus test={test} />
        {test.status === "flagged" && (
          <span className="small muted">
            The reference and most correct attempts agree, so the test is kept.{" "}
            <Link to={`/q/${data.question}/flags`}>See the attempts that don't.</Link>
          </span>
        )}
      </div>

      <section className="grid" aria-labelledby="split-groups">
        <h2 id="split-groups">Groups this test split</h2>
        <div className="split-cards">
          {splits.map(({ parent, children }) => (
            <div key={parent.id} className="card">
              <div className="card-head">
                <h3>{plural(parent.size, "attempt")} that had behaved the same</h3>
                <span className="muted small">
                  {plural(children.length, "group")} now ·{" "}
                  <Link
                    to={`/q/${data.question}/compare?a=${nodeMembers(data, children[0])[0]}&b=${nodeMembers(data, children[1])[0]}`}
                  >
                    compare two
                  </Link>
                </span>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th className="num">Attempts</th>
                    <th>Returns on this test</th>
                    <th>Against the reference</th>
                  </tr>
                </thead>
                <tbody>
                  {children.map((child) => {
                    const got = child.signature.at(-1)!;
                    return (
                      <tr key={child.id}>
                        <td className="num">{child.size}</td>
                        <td>
                          <Behavior value={got} />
                        </td>
                        <td>
                          <Verdict match={got === expected} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </section>

      <nav className="toolbar" aria-label="Other tests">
        {prev && (
          <Link className="button" to={`/q/${data.question}/tests/${prev.round}`}>
            Test {prev.round}
          </Link>
        )}
        {next && (
          <Link className="button" to={`/q/${data.question}/tests/${next.round}`}>
            Test {next.round}
          </Link>
        )}
      </nav>
    </div>
  );
}
