"use client";
import { useState } from "react";
import { Tip, ticks, useWidth } from "./chart";

export interface Column { label: string; value: number; title: string; rows: [string, string][]; strong?: boolean }

/** Columns from zero, with an optional dashed reference line. `strong` columns take the accent colour. */
export function ColumnsChart({ columns, height = 220, reference, unit = "", label }: {
  columns: Column[]; height?: number; reference?: { value: number; label: string }; unit?: string; label: string;
}) {
  const [ref, width] = useWidth(640);
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 22, right: 8, bottom: 26, left: 36 };
  const scale = ticks(0, Math.max(...columns.map((c) => c.value), reference?.value ?? 0), 4);
  const top = scale[scale.length - 1];
  const band = (width - pad.left - pad.right) / columns.length;
  const bar = Math.max(1, Math.min(24, band - 2));
  const y = (v: number) => pad.top + (height - pad.top - pad.bottom) * (1 - v / top);
  const x = (i: number) => pad.left + band * (i + 0.5);
  const every = Math.ceil(Math.max(...columns.map((c) => c.label.length)) * 7.5 / band) || 1;
  const hovered = hover === null ? null : columns[hover];

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={label} onPointerLeave={() => setHover(null)}>
        {scale.map((t) => (
          <g key={t}>
            <line className="grid" x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
            <text x={pad.left - 7} y={y(t) + 4} textAnchor="end">{t}{unit}</text>
          </g>
        ))}
        {columns.map((c, i) => {
          const h = y(0) - y(c.value);
          const r = Math.min(4, h, bar / 2);
          const left = x(i) - bar / 2;
          return (
            <g key={i} onPointerEnter={() => setHover(i)}>
              <rect x={x(i) - band / 2} y={pad.top} width={band} height={height - pad.top - pad.bottom} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${left},${y(0)}V${y(c.value) + r}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}V${y(0)}z`}
                  fill={c.strong ? "var(--series-1)" : "var(--ink-2)"} opacity={hover === i ? 1 : c.strong ? 0.92 : 0.4}
                />
              )}
              {i % every === 0 && <text x={x(i)} y={height - 8} textAnchor="middle">{c.label}</text>}
            </g>
          );
        })}
        {reference && (
          <g pointerEvents="none">
            <line x1={pad.left} x2={width - pad.right} y1={y(reference.value)} y2={y(reference.value)} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="6 4" />
            <text className="name" x={width - pad.right} y={y(reference.value) - 6} textAnchor="end"
              stroke="var(--surface)" strokeWidth={4} paintOrder="stroke">{reference.label}</text>
          </g>
        )}
      </svg>
      {hovered && <Tip x={x(hover!)} y={y(hovered.value)} width={width} title={hovered.title} rows={hovered.rows} />}
    </div>
  );
}
