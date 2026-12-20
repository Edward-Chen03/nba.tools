"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { METRICS, format, show, type LeagueRow, type MetricKey } from "@/lib/metrics";
import { Face } from "./face";

/** Sortable player table. Shows a page at a time and grows on request. */
export function LeagueTable({ rows, metrics, sort, sum, pageSize = 15 }: {
  rows: LeagueRow[]; metrics: MetricKey[]; sort: MetricKey; pageSize?: number;
  /** Per-game stats to add up in a leading Total column, which then sets the default order. */
  sum?: MetricKey[];
}) {
  const [order, setOrder] = useState<{ key: MetricKey | "total"; asc: boolean } | null>(null);
  const [limit, setLimit] = useState(pageSize);
  const keys: (MetricKey | "total")[] = sum ? ["total", ...metrics] : metrics;
  const active = order && keys.includes(order.key) ? order : { key: sum ? ("total" as const) : sort, asc: false };
  const total = (r: LeagueRow) => (sum ?? []).reduce((a, k) => a + (METRICS[k].value(r) ?? 0), 0);

  const sorted = useMemo(() => {
    const value = active.key === "total"
      ? (r: LeagueRow) => (sum ?? []).reduce((a, k) => a + (METRICS[k].value(r) ?? 0), 0)
      : METRICS[active.key].value;
    const direction = active.asc ? 1 : -1;
    return rows.map((r) => ({ r, v: value(r) }))
      .sort((a, b) => (a.v === null ? 1 : b.v === null ? -1 : direction * (a.v - b.v)))
      .map((x) => x.r);
  }, [rows, sum, active.key, active.asc]);

  return (
    <div className="section">
      <div className="table">
        <table>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col" className="l stick">Player</th>
              <th scope="col" className="l">Team</th>
              {keys.map((k) => (
                <th key={k} scope="col" title={k === "total" ? sum!.map((s) => METRICS[s].label).join(" + ") : METRICS[k].name}
                  aria-sort={active.key === k ? (active.asc ? "ascending" : "descending") : undefined}>
                  <button type="button" onClick={() => setOrder({ key: k, asc: active.key === k && !active.asc })}>
                    {k === "total" ? "Total" : METRICS[k].label}{active.key === k && (active.asc ? " ▲" : " ▼")}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, limit).map((r, i) => (
              <tr key={r.player_id}>
                <td className="muted">{i + 1}</td>
                <td className="l stick"><Link className="who" href={`/players/${r.player_id}`}><Face name={r.name} src={r.headshot} size={30} />{r.name}</Link></td>
                <td className="l muted">{r.teams.replaceAll(",", ", ")}</td>
                {keys.map((k) => <td key={k} className={k === active.key ? "sorted" : undefined}>{k === "total" ? format(total(r), 1) : show(r, k)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > limit && (
        <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={() => setLimit(limit + 50)}>
          Show more ({sorted.length - limit} left)
        </button>
      )}
    </div>
  );
}
