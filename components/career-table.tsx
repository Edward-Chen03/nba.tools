"use client";
import { useState } from "react";
import { GROUPS, METRICS, combine, show, type PlayerSeason } from "@/lib/metrics";
import { PLAYOFFS, REGULAR, seasonLabel } from "@/lib/season";

export function CareerTable({ rows }: { rows: PlayerSeason[] }) {
  const [group, setGroup] = useState(GROUPS[0]);
  const hasPlayoffs = rows.some((r) => r.type === PLAYOFFS);
  const hasRegular = rows.some((r) => r.type === REGULAR);
  const [type, setType] = useState(hasRegular ? REGULAR : PLAYOFFS);
  const shown = rows.filter((r) => r.type === type);
  const career = combine(shown);
  // Plus-minus is missing before the early 2000s, so a career figure would cover only part of it.
  if (shown.some((r) => r.pm === null)) career.pm = null;

  return (
    <section className="section">
      <div className="head">
        <h2>Career statistics</h2>
        {hasPlayoffs && hasRegular && (
          <label className="field">Games
            <select value={type} onChange={(e) => setType(Number(e.target.value))}><option value={REGULAR}>Regular season</option><option value={PLAYOFFS}>Playoffs</option></select>
          </label>
        )}
      </div>
      <div className="tabs" role="group" aria-label="Statistics shown">
        {GROUPS.map((g) => <button key={g.key} type="button" aria-pressed={g === group} onClick={() => setGroup(g)}>{g.label}</button>)}
      </div>
      <div className="table">
        <table>
          <thead><tr><th className="l stick">Season</th><th className="l">Team</th>{group.metrics.map((k) => <th key={k} title={METRICS[k].name}>{METRICS[k].label}</th>)}</tr></thead>
          <tbody>
            {[...shown].reverse().map((r) => (
              <tr key={r.season}><td className="l stick">{seasonLabel(r.season)}</td><td className="l">{r.teams.replaceAll(",", ", ")}</td>{group.metrics.map((k) => <td key={k}>{show(r, k)}</td>)}</tr>
            ))}
          </tbody>
          {shown.length > 1 && <tfoot><tr><td className="l stick">Career</td><td className="l">{shown.length} seasons</td>{group.metrics.map((k) => <td key={k}>{show(career, k)}</td>)}</tr></tfoot>}
        </table>
      </div>
      {shown[0].season === 1994 && <p className="small muted">Data begins in 1993-94, so earlier seasons are missing from the career line.</p>}
    </section>
  );
}
