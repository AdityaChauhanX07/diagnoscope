import { useState, type PointerEvent } from "react";
import { score } from "../format";
import { useWidth } from "./hooks";

export interface Bar {
  key: string;
  label: string;
  value: number;
  color: string;
  range?: [number, number];
  detail: string;
}

const BAR_LABEL = 170;
const BAR_ROW = 34;
// Below this width each label sits above its bar instead of beside it.
const STACK_BELOW = 440;
const STACKED_ROW = 46;
const BAR_HEIGHT = 18;
const VALUE_ROOM = 44;

/** Horizontal bars on a 0 to 1 scale, each value labeled at its end. */
export function BarChart({ bars, label }: { bars: Bar[]; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; bar: Bar } | null>(null);
  const stacked = width < STACK_BELOW;
  const labelWidth = stacked ? 0 : BAR_LABEL;
  const row = stacked ? STACKED_ROW : BAR_ROW;
  const plot = Math.max(width - labelWidth - VALUE_ROOM, 80);
  const x = (v: number) => labelWidth + v * plot;
  const height = bars.length * row + 24;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={height} role="group" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={x(t)} x2={x(t)} y1={0} y2={height - 22} />
            <text x={x(t)} y={height - 6} textAnchor="middle">
              {t}
            </text>
          </g>
        ))}
        {bars.map((bar, i) => {
          const top = i * row;
          const y = stacked ? top + 20 : top + (row - BAR_HEIGHT) / 2;
          const w = Math.max(bar.value * plot, 2);
          return (
            <g
              key={bar.key}
              tabIndex={0}
              role="img"
              aria-label={`${bar.label}: ${score(bar.value)}`}
              onPointerMove={(e) => setTip({ x: e.clientX, y: e.clientY, bar })}
              onPointerLeave={() => setTip(null)}
              onFocus={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                setTip({ x: box.right - VALUE_ROOM, y: box.top, bar });
              }}
              onBlur={() => setTip(null)}
            >
              <rect x={0} y={top} width={width} height={row} fill="transparent" />
              <text x={0} y={stacked ? top + 13 : y + BAR_HEIGHT / 2 + 4}>
                {bar.label}
              </text>
              <path d={barPath(x(0), y, w, BAR_HEIGHT)} fill={bar.color} />
              {bar.range && (
                <line
                  className="range-line"
                  x1={x(bar.range[0])}
                  x2={x(bar.range[1])}
                  y1={y + BAR_HEIGHT / 2}
                  y2={y + BAR_HEIGHT / 2}
                />
              )}
              <text
                className="value-label"
                x={x(Math.max(bar.value, bar.range?.[1] ?? 0)) + 6}
                y={y + BAR_HEIGHT / 2 + 4}
              >
                {score(bar.value)}
              </text>
            </g>
          );
        })}
      </svg>
      {tip && (
        <div className="tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          <strong>{tip.bar.label}</strong>
          <div className="muted">{tip.bar.detail}</div>
        </div>
      )}
    </div>
  );
}

// A bar anchored square at the baseline with a 4px rounded end.
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h / 2);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

export interface Series {
  key: string;
  label: string;
  color: string;
  values: number[];
}

const LINE_HEIGHT = 260;
const PAD = { top: 16, right: 150, bottom: 40, left: 44 };
// Below this width the series are named in a legend under the chart.
const LEGEND_BELOW = 520;
const NARROW_RIGHT = 20;
const END_LABEL_GAP = 16;
const TOOLTIP_WIDTH = 190;

/** Lines over a shared integer x axis, named at their ends. */
export function LineChart({
  series,
  label,
  xLabel,
}: {
  series: Series[];
  label: string;
  xLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values);
  const lo = Math.floor(Math.min(...all) * 10 - 0.5) / 10;
  const hi = Math.ceil(Math.max(...all) * 10 + 0.5) / 10;
  const steps = Math.max(...series.map((s) => s.values.length)) - 1;
  const narrow = width < LEGEND_BELOW;
  const plotW = Math.max(width - PAD.left - (narrow ? NARROW_RIGHT : PAD.right), 100);
  const plotH = LINE_HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (steps ? (i / steps) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * plotH;
  const yTicks = Array.from({ length: Math.round((hi - lo) * 10) + 1 }, (_, i) => lo + i / 10);

  const ends = series.map((s) => ({ s, y: y(s.values.at(-1)!) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) {
    ends[i].y = Math.max(ends[i].y, ends[i - 1].y + END_LABEL_GAP);
  }

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * steps);
    setHover(Math.min(Math.max(i, 0), steps));
  };

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={LINE_HEIGHT} role="img" aria-label={label}>
        {yTicks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
              {t.toFixed(1)}
            </text>
          </g>
        ))}
        {Array.from({ length: steps + 1 }, (_, i) => (
          <text key={i} x={x(i)} y={PAD.top + plotH + 18} textAnchor="middle">
            {i}
          </text>
        ))}
        <text x={PAD.left + plotW / 2} y={LINE_HEIGHT - 4} textAnchor="middle">
          {xLabel}
        </text>
        {hover !== null && (
          <line
            className="axis-line"
            x1={x(hover)}
            x2={x(hover)}
            y1={PAD.top}
            y2={PAD.top + plotH}
          />
        )}
        {/* Drawn in reverse so the first series stays on top where lines coincide. */}
        {series.toReversed().map((s) => (
          <g key={s.key}>
            <polyline
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {s.values.map((v, i) => (
              <circle
                key={i}
                cx={x(i)}
                cy={y(v)}
                r={4}
                fill={s.color}
                stroke="var(--surface)"
                strokeWidth={2}
              />
            ))}
          </g>
        ))}
        {!narrow &&
          ends.map(({ s, y: labelY }) => (
            <g key={s.key}>
              <circle cx={x(s.values.length - 1) + 14} cy={labelY - 4} r={4} fill={s.color} />
              <text x={x(s.values.length - 1) + 24} y={labelY}>
                {s.label} <tspan className="value-label">{score(s.values.at(-1)!)}</tspan>
              </text>
            </g>
          ))}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {narrow && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.key}>
              <i className="swatch" style={{ background: s.color }} />
              {s.label} <strong>{score(s.values.at(-1)!)}</strong>
            </span>
          ))}
        </div>
      )}
      {hover !== null && (
        <div
          className="tooltip"
          style={{
            position: "absolute",
            left: Math.min(x(hover) + 12, width - TOOLTIP_WIDTH),
            top: PAD.top,
          }}
          role="status"
        >
          <strong>
            {hover} {hover === 1 ? "test" : "tests"} added
          </strong>
          {series
            .filter((s) => hover < s.values.length)
            .map((s) => (
              <div key={s.key} className="tooltip-row">
                <i className="swatch" style={{ background: s.color }} />
                {s.label}
                <span className="value">{score(s.values[hover])}</span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
