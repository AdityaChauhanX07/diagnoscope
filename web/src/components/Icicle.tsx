import { useState } from "react";
import { parseBehavior, plural } from "../format";
import type { Segment } from "../layout";
import { useWidth } from "./hooks";

const ROW = 40;
const LABEL = 26;
// Room for a row label whose test call needs a line of its own.
const LABEL_TWO_LINES = 42;
const GAP = 14;
const MIN_LABEL_WIDTH = 30;
// Rough glyph widths at the label size, for deciding where a call fits.
const SANS_CHAR = 6.8;
const MONO_CHAR = 7.6;

const fits = (title: string, call: string, width: number) =>
  title.length * SANS_CHAR + 8 + call.length * MONO_CHAR <= width;

function clip(call: string, width: number) {
  const room = Math.floor(width / MONO_CHAR);
  return call.length > room ? `${call.slice(0, room - 1)}…` : call;
}

interface Props {
  rows: Segment[][];
  rowLabels: { title: string; call?: string }[];
  step: number;
  selected: string | null;
  // Node ids related to the selected group; everything else is dimmed.
  lineage: Set<string> | null;
  onSelect: (segment: Segment) => void;
}

type Tip = { x: number; y: number; segment: Segment };

function fill(seg: Segment) {
  if (seg.rare) return "var(--rare-fill)";
  return seg.split ? "var(--accent)" : "var(--neutral-fill)";
}

function describeSegment(seg: Segment) {
  if (seg.rare) {
    return `${plural(seg.nodes.length, "small group")}, ${plural(seg.size, "submission")} in all`;
  }
  const last = seg.nodes[0].signature.at(-1);
  const out = last ? parseBehavior(last).text : "";
  return `${plural(seg.size, "submission")}${seg.round > 0 ? `, output ${out}` : ""}`;
}

function tipNote(seg: Segment) {
  if (seg.rare) return `${plural(seg.nodes.length, "group")} of 1 or 2 submissions`;
  if (seg.round === 0) return "fail the course's tests the same way";
  return seg.split ? "split out by this test" : "left whole by this test";
}

export function Icicle({ rows, rowLabels, step, selected, lineage, onSelect }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const total = rows[0]?.reduce((sum, s) => sum + s.size, 0) ?? 1;
  const scale = width / total;
  const twoLines = rowLabels.some((l) => l.call && !fits(l.title, l.call, width));
  const labelHeight = twoLines ? LABEL_TWO_LINES : LABEL;
  const height = rows.length * (labelHeight + ROW + GAP);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg
        className="icicle"
        width={width}
        height={height}
        role="group"
        aria-label="Groups of failing submissions after each added test"
      >
        {rows.map((row, r) => {
          const y = r * (labelHeight + ROW + GAP);
          const { title, call } = rowLabels[r];
          return (
            <g key={r} className={`row ${r > step ? "hidden" : ""}`} aria-hidden={r > step}>
              <text x={0} y={y + 16} className="row-label">
                {title}
                {call &&
                  (twoLines ? (
                    <tspan className="row-call" x={0} dy={17}>
                      {clip(call, width)}
                    </tspan>
                  ) : (
                    <tspan className="row-call" dx={8}>
                      {call}
                    </tspan>
                  ))}
              </text>
              {row.map((seg) => {
                const x = seg.x * scale + 1;
                const w = Math.max(seg.size * scale - 2, 1);
                const label = describeSegment(seg);
                const faded = lineage && !seg.nodes.some((n) => lineage.has(n.id));
                return (
                  <g key={seg.key} className={faded ? "faded" : undefined}>
                    <rect
                      className={`seg ${selected === seg.key ? "selected" : ""}`}
                      x={x}
                      y={y + labelHeight}
                      width={w}
                      height={ROW}
                      rx={Math.min(4, w / 2)}
                      fill={fill(seg)}
                      tabIndex={r > step ? -1 : 0}
                      role="button"
                      aria-label={label}
                      aria-pressed={selected === seg.key}
                      onClick={() => onSelect(seg)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelect(seg);
                        }
                      }}
                      onPointerMove={(e) => setTip({ x: e.clientX, y: e.clientY, segment: seg })}
                      onPointerLeave={() => setTip(null)}
                      onFocus={(e) => {
                        const box = e.currentTarget.getBoundingClientRect();
                        setTip({ x: box.left + box.width / 2, y: box.top, segment: seg });
                      }}
                      onBlur={() => setTip(null)}
                    />
                    {w >= MIN_LABEL_WIDTH && !seg.rare && (
                      <text
                        className="seg-label"
                        x={x + 8}
                        y={y + labelHeight + ROW / 2 + 4}
                        fill={seg.split ? "var(--on-accent)" : "var(--ink)"}
                      >
                        {seg.size}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      {tip && (
        <div className="tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          <strong>{plural(tip.segment.size, "submission")}</strong>
          <div className="muted">{tipNote(tip.segment)}</div>
          {!tip.segment.rare && tip.segment.round > 0 && (
            <div className="tooltip-row">
              returns{" "}
              <span className="value">
                {parseBehavior(tip.segment.nodes[0].signature.at(-1)!).text}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
