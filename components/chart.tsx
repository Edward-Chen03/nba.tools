"use client";
import { useEffect, useRef, useState } from "react";

/** Charts are drawn at the real pixel width, so text stays the same size on every screen. */
export function useWidth(initial: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round tick values covering [min, max]. */
export function ticks(min: number, max: number, count: number): number[] {
  if (max <= min) max = min + 1;
  const rough = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const out: number[] = [];
  for (let i = Math.floor(min / step); i <= Math.ceil(max / step); i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}

export function Tip({ x, y, width, title, rows }: { x: number; y: number; width: number; title: string; rows: [string, string][] }) {
  return (
    <div className="tip" style={{ left: Math.min(width - 90, Math.max(90, x)), top: y }} role="status">
      <b>{title}</b>
      <dl>{rows.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}
