import { Link, useParams } from "react-router";
import { nodeMembers } from "../attempts";
import { Behavior, Check, Verdict, Warn } from "../components/Behavior";
import { plural, SOURCE_NAMES } from "../format";
import { paths } from "../paths";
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
            <Link to={paths.evidence(data.question)}>Back to the split view</Link>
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
        <Link to={paths.evidence(data.question)}>Split view</Link> / Test {round}
      </nav>
      <header className="page-head">
        <p className="eyebrow">
          Test {round} of {data.added.length}
        </p>
        <h1 className="mono test-title">{test.call}</h1>
        <p className="lede">
          The reference returns <Behavior value={expected} />. Of the inputs that passed validation
          in round {round}, this one scored highest: it separates the most pairs of submissions that
          still shared a group, less a penalty for leaving groups of one or two.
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

      <section className="card" aria-labelledby="checks">
        <h2 id="checks">Validation</h2>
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
              The reference solution returns <Behavior value={expected} />. Expected outputs only
              ever come from the reference.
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
                <Link to={paths.check(data.question)}>flagged for a second look</Link>.
              </span>
            </li>
          )}
          <li>
            <Check />
            <span>
              Splits {plural(splits.length, "group")} and scored highest of the round's candidates.
            </span>
          </li>
        </ul>
      </section>

      <section className="grid" aria-labelledby="split-groups">
        <h2 id="split-groups">Groups this test split</h2>
        <div className="split-cards">
          {splits.map(({ parent, children }) => (
            <div key={parent.id} className="card">
              <div className="card-head">
                <h3>{plural(parent.size, "submission")} that had behaved the same</h3>
                <span className="muted small">
                  {plural(children.length, "group")} now ·{" "}
                  <Link
                    to={`${paths.compare(data.question)}?a=${nodeMembers(data, children[0])[0]}&b=${nodeMembers(data, children[1])[0]}`}
                  >
                    compare two
                  </Link>
                </span>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th className="num">Submissions</th>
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
          <Link className="button" to={paths.test(data.question, prev.round)}>
            Test {prev.round}
          </Link>
        )}
        {next && (
          <Link className="button" to={paths.test(data.question, next.round)}>
            Test {next.round}
          </Link>
        )}
      </nav>
    </div>
  );
}
