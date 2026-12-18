import { useState } from "react";
import { parseBehavior, plural } from "../format";
import type { Segment } from "../layout";
import { useWidth } from "./hooks";

const ROW = 40;
const LABEL = 26;
const GAP = 14;
const MIN_LABEL_WIDTH = 30;

interface Props {
  rows: Segment[][];
  rowLabels: { title: string; call?: string }[];
  step: number;
  selected: string | null;
  onSelect: (segment: Segment) => void;
}

type Tip = { x: number; y: number; segment: Segment };

function fill(seg: Segment) {
  if (seg.rare) return "var(--rare-fill)";
  return seg.split ? "var(--accent)" : "var(--neutral-fill)";
}

function describeSegment(seg: Segment) {
  if (seg.rare) {
    return `${plural(seg.nodes.length, "small group")}, ${plural(seg.size, "attempt")} in all`;
  }
  const last = seg.nodes[0].signature.at(-1);
  const out = last ? parseBehavior(last).text : "";
  return `${plural(seg.size, "attempt")}${seg.round > 0 ? `, output ${out}` : ""}`;
}

export function Icicle({ rows, rowLabels, step, selected, onSelect }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const total = rows[0]?.reduce((sum, s) => sum + s.size, 0) ?? 1;
  const scale = width / total;
  const height = rows.length * (LABEL + ROW + GAP);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg
        className="icicle"
        width={width}
        height={height}
        role="group"
        aria-label="Groups of buggy attempts after each added test"
      >
        {rows.map((row, r) => {
          const y = r * (LABEL + ROW + GAP);
          return (
            <g key={r} className={`row ${r > step ? "hidden" : ""}`} aria-hidden={r > step}>
              <text x={0} y={y + 16} className="row-label">
                {rowLabels[r].title}
                {rowLabels[r].call && (
                  <tspan className="row-call" dx={8}>
                    {rowLabels[r].call}
                  </tspan>
                )}
              </text>
              {row.map((seg) => {
                const x = seg.x * scale + 1;
                const w = Math.max(seg.size * scale - 2, 1);
                const label = describeSegment(seg);
                return (
                  <g key={seg.key}>
                    <rect
                      className={`seg ${selected === seg.key ? "selected" : ""}`}
                      x={x}
                      y={y + LABEL}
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
                        y={y + LABEL + ROW / 2 + 4}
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
          <strong>{plural(tip.segment.size, "attempt")}</strong>
          <div className="muted">
            {tip.segment.rare
              ? `${plural(tip.segment.nodes.length, "group")} of 1 or 2 attempts`
              : tip.segment.split
                ? "split out by this test"
                : "unchanged by this test"}
          </div>
        </div>
      )}
    </div>
  );
}
