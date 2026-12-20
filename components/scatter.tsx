"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Tip, ticks, useWidth } from "./chart";

export interface Point { id: number; name: string; x: number; y: number; category?: string; rows: [string, string][]; highlight: boolean }

/** Highest values are labelled; hovering picks the closest point, clicking opens the player. */
export function Scatter({ points, xLabel, yLabel, categories }: {
  points: Point[]; xLabel: string; yLabel: string; categories?: string[];
}) {
  const router = useRouter();
  const [ref, width] = useWidth(1160);
  const [hover, setHover] = useState<Point | null>(null);
  const height = width < 600 ? 400 : 520;
  const pad = { top: 16, right: 20, bottom: 46, left: 52 };

  const { xs, ys, placed, labels } = useMemo(() => {
    const range = (v: number[], n: number) => ticks(Math.min(...v), Math.max(...v), n);
    const xs = categories ? categories.map((_, i) => i) : range(points.map((p) => p.x), width < 600 ? 4 : 8);
    const ys = range(points.map((p) => p.y), 6);
    const x0 = categories ? -0.5 : xs[0], x1 = categories ? categories.length - 0.5 : xs[xs.length - 1];
    const px = (v: number) => pad.left + ((v - x0) / (x1 - x0)) * (width - pad.left - pad.right);
    const py = (v: number) => height - pad.bottom - ((v - ys[0]) / (ys[ys.length - 1] - ys[0])) * (height - pad.top - pad.bottom);
    const placed = points.map((p) => ({ ...p, px: px(p.x), py: py(p.y) }));

    // Label highlighted players, then the highest ones, skipping any label that would collide.
    const boxes: { x: number; y: number; w: number }[] = [];
    const labels: { id: number; name: string; x: number; y: number; end: boolean }[] = [];
    const order = [...placed].sort((a, b) => Number(b.highlight) - Number(a.highlight) || b.y - a.y);
    for (const p of order.slice(0, 40)) {
      if (labels.length >= (width < 600 ? 5 : 14) && !p.highlight) break;
      const w = p.name.length * 6.8;
      const clear = (x: number) => x > pad.left && x + w < width
        && !boxes.some((b) => x < b.x + b.w && b.x < x + w && Math.abs(b.y - p.py) < 15)
        && !placed.some((o) => o.id !== p.id && o.px > x - 5 && o.px < x + w && Math.abs(o.py - p.py) < 9);
      // Right of the dot if there is room, otherwise left of it.
      const x = [p.px + 9, p.px - 9 - w].find(clear);
      if (x === undefined) continue;
      const end = x < p.px;
      boxes.push({ x, y: p.py, w });
      labels.push({ id: p.id, name: p.name, x: end ? p.px - 9 : p.px + 9, y: p.py + 4, end });
    }
    return { xs: xs.map((v, i) => ({ at: px(v), text: categories ? categories[i] : String(v) })), ys: ys.map((v) => ({ at: py(v), text: String(v) })), placed, labels };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pad is constant
  }, [points, categories, width, height]);

  const anyHighlight = points.some((p) => p.highlight);
  const active = placed.find((p) => p.id === hover?.id);
  const nearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - box.left, my = e.clientY - box.top;
    let best: Point | null = null, distance = 30 ** 2;
    for (const p of placed) {
      const d = (p.px - mx) ** 2 + (p.py - my) ** 2;
      if (d < distance) [best, distance] = [p, d];
    }
    setHover(best);
  };
  const slant = !!categories && categories.length > width / 40;

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={`${yLabel} against ${xLabel}. The table below has the same data.`}
        style={{ cursor: active ? "pointer" : undefined, touchAction: "pan-y" }}
        onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={() => setHover(null)}
        onClick={(e) => { if (active && (e.nativeEvent as PointerEvent).pointerType !== "touch") router.push(`/players/${active.id}`); }}>
        {ys.map((t) => <g key={t.text}><line className="grid" x1={pad.left} x2={width - pad.right} y1={t.at} y2={t.at} /><text x={pad.left - 8} y={t.at + 4} textAnchor="end">{t.text}</text></g>)}
        {xs.map((t) => (
          <text key={t.text} x={t.at} y={height - pad.bottom + 18} textAnchor={slant ? "end" : "middle"} fontSize={slant ? 10 : undefined}
            transform={slant ? `rotate(-60 ${t.at} ${height - pad.bottom + 14})` : undefined}>{t.text}</text>
        ))}
        {!slant && <text className="name" x={(width + pad.left) / 2} y={height - 6} textAnchor="middle">{xLabel}</text>}
        <text className="name" transform={`translate(13 ${(height - pad.bottom + pad.top) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
        {placed.map((p) => (
          <circle key={p.id} cx={p.px} cy={p.py} r={p.highlight ? 6 : 4.5} stroke="var(--surface)" strokeWidth={1.5}
            fill={p.highlight ? "var(--series-2)" : "var(--series-1)"} opacity={anyHighlight && !p.highlight ? 0.3 : 0.85} />
        ))}
        {labels.map((l) => (
          <text key={l.id} className="name" x={l.x} y={l.y} textAnchor={l.end ? "end" : "start"} stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">{l.name}</text>
        ))}
        {active && <circle cx={active.px} cy={active.py} r={8} fill="none" stroke="var(--ink)" strokeWidth={2} />}
      </svg>
      {active && <Tip x={active.px} y={active.py} width={width} title={active.name} rows={active.rows} />}
    </div>
  );
}
