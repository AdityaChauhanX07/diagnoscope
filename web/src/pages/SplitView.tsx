import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Behavior, TestStatus, Verdict } from "../components/Behavior";
import { Icicle } from "../components/Icicle";
import { plural, SOURCE_NAMES } from "../format";
import { layoutSplits, type Segment } from "../layout";
import type { QuestionData, SplitNode } from "../types";
import { assignmentLabel, paths } from "../paths";
import { useData } from "./QuestionLayout";

const REPLAY_STEP_MS = 1100;

export function SplitView() {
  const data = useData();
  const { counts, added } = data;
  const rows = useMemo(() => layoutSplits(data.nodes), [data.nodes]);
  const last = rows.length - 1;
  const [step, setStep] = useState(last);
  const [playing, setPlaying] = useState(false);
  // Open on the largest group the last test split, so the panel has something to show.
  const [selected, setSelected] = useState<Segment | null>(
    () =>
      rows[last]?.filter((seg) => seg.split && !seg.rare).sort((a, b) => b.size - a.size)[0] ??
      null,
  );

  useEffect(() => {
    if (!playing) return;
    if (step >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), REPLAY_STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, step, last]);

  const goTo = (next: number) => {
    setPlaying(false);
    setStep(next);
    if (selected && selected.round > next) setSelected(null);
  };

  // The opening selection only fills the panel; tracing starts with the reader's first pick.
  const [traced, setTraced] = useState(false);
  const lineage = useMemo(
    () =>
      traced && selected && !selected.rare ? traceLineage(selected.nodes[0], data.nodes) : null,
    [traced, selected, data.nodes],
  );

  const rowLabels = rows.map((row, r) => {
    const groups = row.reduce((sum, seg) => sum + seg.nodes.length, 0);
    return r === 0
      ? { title: `${counts.originalTests} original tests · ${groups} groups` }
      : { title: `Test ${r} · ${groups} groups`, call: added[r - 1]?.call };
  });

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">{assignmentLabel(data.question)} · Split view</p>
        <h1>How the added tests split the class</h1>
        <p className="lede">
          The course's {plural(counts.originalTests, "test")} put {counts.grouped.toLocaleString()}{" "}
          failing submissions into {plural(counts.baselineGroups, "group")}, one per distinct way of
          failing. Each test Diagnoscope added splits groups whose code behaves the same on every
          earlier test, so that each group left holds one mistake.
        </p>
      </header>

      <div className="stats">
        <Stat
          label="Failing submissions"
          value={counts.grouped}
          note={`of ${counts.attempts} submitted`}
        />
        <Stat
          label="Groups, original tests"
          value={counts.baselineGroups}
          note="submissions that fail identically"
        />
        <Stat
          label="Groups, with Diagnoscope"
          value={counts.finalGroups}
          note={`after ${plural(counts.testsAdded, "added test")}`}
        />
        <Stat
          label="Passing submissions flagged"
          value={data.flags.length}
          note="disagree with the reference"
        />
      </div>

      <div className="split-layout">
        <section className="card" aria-labelledby="splits">
          <div className="card-head">
            <div>
              <h2 id="splits">How each added test splits the groups</h2>
              <p className="muted small">
                Each bar is a group of submissions that behave the same on every test so far. Width
                is the number of submissions.
              </p>
            </div>
            <button
              className="button"
              onClick={() => {
                setSelected(null);
                setStep(0);
                setPlaying(true);
              }}
            >
              Replay
            </button>
          </div>
          <div className="stepper">
            <button className="button" onClick={() => goTo(step - 1)} disabled={step === 0}>
              Previous
            </button>
            <input
              type="range"
              min={0}
              max={last}
              value={step}
              onChange={(e) => goTo(Number(e.target.value))}
              aria-label="Tests added"
              aria-valuetext={rowLabels[step]?.title}
            />
            <button className="button" onClick={() => goTo(step + 1)} disabled={step === last}>
              Next
            </button>
          </div>
          <p className="step-summary" aria-live="polite">
            <StepSummary data={data} step={step} />
          </p>
          <Icicle
            rows={rows}
            rowLabels={rowLabels}
            step={step}
            selected={selected?.key ?? null}
            lineage={lineage}
            onSelect={(seg) => {
              setTraced(true);
              setSelected(seg.key === selected?.key && traced ? null : seg);
            }}
          />
          <div className="legend">
            <span>
              <i className="swatch" style={{ background: "var(--accent)" }} /> Split by this test
            </span>
            <span>
              <i className="swatch" style={{ background: "var(--neutral-fill)" }} /> Left whole
            </span>
            <span>
              <i className="swatch" style={{ background: "var(--rare-fill)" }} /> Groups of 1 or 2
              submissions, bundled
            </span>
          </div>
          <details className="disclosure">
            <summary>Show this step as a table</summary>
            <GroupTable row={rows[step] ?? []} data={data} onSelect={setSelected} />
          </details>
        </section>

        <aside className="card panel" aria-live="polite">
          <GroupPanel
            segment={selected}
            data={data}
            last={last}
            onClear={() => setSelected(null)}
          />
        </aside>
      </div>

      <TestsTable data={data} />
    </div>
  );
}

/** The selected group, the groups it came from and the groups it splits into. */
function traceLineage(node: SplitNode, nodes: SplitNode[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const ids = new Set<string>();
  for (let n: SplitNode | undefined = node; n; n = n.parent ? byId.get(n.parent) : undefined) {
    ids.add(n.id);
  }
  // Nodes come in round order, so a child is always seen after its parent.
  for (const n of nodes) if (n.parent && ids.has(n.parent) && n.round > node.round) ids.add(n.id);
  return ids;
}

function StepSummary({ data, step }: { data: QuestionData; step: number }) {
  const groupsAt = (round: number) => data.nodes.filter((n) => n.round === round);
  const now = groupsAt(step);
  if (step === 0) {
    return (
      <>
        The course's {plural(data.counts.originalTests, "test")} sort{" "}
        {data.counts.grouped.toLocaleString()} failing submissions into{" "}
        <strong>{plural(now.length, "group")}</strong>.
      </>
    );
  }
  const before = groupsAt(step - 1);
  const parents = new Map<string, number>();
  for (const n of now) parents.set(n.parent!, (parents.get(n.parent!) ?? 0) + 1);
  const split = [...parents.values()].filter((kids) => kids > 1);
  const into = split.reduce((sum, kids) => sum + kids, 0);
  return (
    <>
      Test {step}, <code>{data.added[step - 1]?.call}</code>, splits {plural(split.length, "group")}{" "}
      into {into}, taking the total from {before.length} to <strong>{now.length}</strong>.
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value.toLocaleString()}</div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function GroupPanel({
  segment,
  data,
  last,
  onClear,
}: {
  segment: Segment | null;
  data: QuestionData;
  last: number;
  onClear: () => void;
}) {
  if (!segment) {
    return (
      <div className="panel-empty">
        <h3>Pick a group</h3>
        <p className="muted small">
          Click or tab to any bar to trace where its group came from and what it splits into, and to
          see what its submissions return on each test.
        </p>
      </div>
    );
  }
  if (segment.rare) {
    return (
      <div className="panel-body">
        <h3>{plural(segment.nodes.length, "small group")}</h3>
        <p className="muted small">
          {plural(segment.size, "submission")} in groups of one or two. They are too small to
          summarize and are listed as{" "}
          <Link to={`${paths.remaining(data.question)}#rare`}>one-off submissions</Link>.
        </p>
      </div>
    );
  }

  const node = segment.nodes[0];
  const children = data.nodes.filter((n) => n.parent === node.id);
  const pattern = data.patterns.find((p) => p.group === node.group);
  return (
    <div className="panel-body">
      <div className="panel-title">
        <div>
          <h3>{plural(node.size, "submission")}</h3>
          <p className="muted small">
            {node.round === 0 ? "Grouped by the original tests" : `After test ${node.round}`}
          </p>
        </div>
        <button className="button quiet small" onClick={onClear}>
          Clear
        </button>
      </div>
      <div className="behavior-rows">
        {node.signature.map((got, i) => {
          const test = data.tests[i];
          return (
            <div key={test.call} className="behavior-row">
              <span className="call">{test.call}</span>
              <div className="behavior-compare">
                <span className="small muted">returns</span> <Behavior value={got} />
                <Verdict match={got === test.expected} />
              </div>
              {got !== test.expected && (
                <span className="small muted">
                  reference: <Behavior value={test.expected} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {node.round < last ? (
        <p className="small muted">
          {children.length > 1
            ? `Test ${node.round + 1} splits it into ${children.length} groups.`
            : `Test ${node.round + 1} leaves it whole.`}
        </p>
      ) : (
        pattern?.likely_cause && (
          <div className="panel-pattern">
            <p className="field-label">Likely cause (draft)</p>
            <p className="small">{pattern.likely_cause}</p>
            <Link to={paths.mistake(data.question, node.group)}>Open this mistake</Link>
          </div>
        )
      )}
    </div>
  );
}

function GroupTable({
  row,
  data,
  onSelect,
}: {
  row: Segment[];
  data: QuestionData;
  onSelect: (segment: Segment) => void;
}) {
  const round = row[0]?.round ?? 0;
  const newest = data.tests[data.counts.originalTests + round - 1];
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Group</th>
          <th className="num">Submissions</th>
          <th>{round === 0 ? "Fails" : <>Returns on {newest.call}</>}</th>
        </tr>
      </thead>
      <tbody>
        {row.map((seg) => {
          const node = seg.nodes[0];
          let detail;
          if (seg.rare) detail = `${seg.nodes.length} groups`;
          else if (round === 0) {
            const failed = node.signature.filter((b, i) => b !== data.tests[i].expected).length;
            detail = `${failed} of ${node.signature.length} tests`;
          } else detail = <Behavior value={node.signature.at(-1)!} />;
          return (
            <tr key={seg.key}>
              <td>
                <button className="link-button" onClick={() => onSelect(seg)}>
                  {seg.rare ? "Small groups" : `Group ${node.group}`}
                </button>
              </td>
              <td className="num">{seg.size}</td>
              <td>{detail}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TestsTable({ data }: { data: QuestionData }) {
  const original = data.tests.filter((t) => t.original);
  return (
    <section className="card" aria-labelledby="tests">
      <div className="card-head">
        <div>
          <h2 id="tests">Tests</h2>
          <p className="muted small">
            The course's {original.length} tests, then the ones Diagnoscope added, in the order it
            picked them. Pairs separated counts pairs of submissions that shared a group before the
            test and don't after it.
          </p>
        </div>
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Test</th>
              <th>Reference returns</th>
              <th>Proposed by</th>
              <th className="num">Pairs separated</th>
              <th>Checked against passing submissions</th>
            </tr>
          </thead>
          <tbody>
            {original.map((t) => (
              <tr key={t.call}>
                <td className="call">{t.call}</td>
                <td>
                  <Behavior value={t.expected} />
                </td>
                <td className="muted">course</td>
                <td className="num muted">n/a</td>
                <td />
              </tr>
            ))}
            {data.added.map((t) => (
              <tr key={t.call}>
                <td className="call">
                  <Link to={paths.test(data.question, t.round)}>{t.call}</Link>
                </td>
                <td>
                  <Behavior value={data.tests[original.length + t.round - 1].expected} />
                </td>
                <td>{SOURCE_NAMES[t.source]}</td>
                <td className="num">{t.separated.toLocaleString()}</td>
                <td>
                  <TestStatus test={t} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Stopped: {data.stopReason}.</p>
    </section>
  );
}
