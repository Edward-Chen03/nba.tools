"use client";
import Link from "next/link";
import { useState } from "react";
import { GROUPS, METRICS, combine, show, type PlayerSeason, type SeasonTotals } from "@/lib/metrics";
import { PLAYOFFS, REGULAR, seasonLabel } from "@/lib/season";
import { Face } from "./face";
import { useParamSetter } from "./params";
import { PlayerPicker } from "./player-picker";

export function ComparePickers({ a, b }: { a: string | null; b: string | null }) {
  const { set } = useParamSetter();
  return (
    <div className="controls">
      <PlayerPicker label="First player" selected={a} onSelect={(p) => set({ a: p.id })} />
      <PlayerPicker label="Second player" selected={b} onSelect={(p) => set({ b: p.id })} />
    </div>
  );
}

interface Side { id: number; name: string; headshot: string | null; rows: PlayerSeason[] }
type Choice = number | "career";

export function Comparison({ a, b }: { a: Side; b: Side }) {
  const [type, setType] = useState(REGULAR);
  const [group, setGroup] = useState(GROUPS[0]);
  const [chosen, setChosen] = useState<{ a?: Choice; b?: Choice }>({});

  const pick = (side: Side, choice: Choice | undefined) => {
    const rows = side.rows.filter((r) => r.type === type);
    const seasons = rows.map((r) => r.season).reverse();
    const value: Choice = choice === "career" || (choice && seasons.includes(choice)) ? choice : (seasons[0] ?? "career");
    const totals: SeasonTotals | null = !rows.length ? null : value === "career" ? combine(rows) : rows.find((r) => r.season === value)!;
    return { seasons, value, totals };
  };
  const left = pick(a, chosen.a), right = pick(b, chosen.b);

  const header = (side: Side, key: "a" | "b", state: typeof left) => (
    <div style={{ "--side": `var(--series-${key === "a" ? 1 : 2})` } as React.CSSProperties}>
      <Face name={side.name} src={side.headshot} size={64} />
      <div className="section" style={{ gap: 4 }}>
        <h2><Link href={`/players/${side.id}`}>{side.name}</Link></h2>
        <select aria-label={`Season for ${side.name}`} value={state.value} onChange={(e) => setChosen({ ...chosen, [key]: e.target.value === "career" ? "career" : +e.target.value })}>
          {state.seasons.map((s) => <option key={s} value={s}>{seasonLabel(s)}</option>)}
          <option value="career">Career</option>
        </select>
      </div>
    </div>
  );

  return (
    <>
      <div className="versus">{header(a, "a", left)}{header(b, "b", right)}</div>
      <section className="section">
        <div className="head" style={{ alignItems: "center" }}>
          <div className="tabs" role="group" aria-label="Statistics shown">
            {GROUPS.map((g) => <button key={g.key} type="button" aria-pressed={g === group} onClick={() => setGroup(g)}>{g.label}</button>)}
          </div>
          <label className="field">Games
            <select value={type} onChange={(e) => setType(+e.target.value)}><option value={REGULAR}>Regular season</option><option value={PLAYOFFS}>Playoffs</option></select>
          </label>
        </div>
        {left.totals && right.totals ? (
          <>
          <div className="panel compare">
            {group.metrics.map((k) => {
              const m = METRICS[k];
              const va = m.value(left.totals!), vb = m.value(right.totals!);
              const comparable = va !== null && vb !== null && show(left.totals!, k) !== show(right.totals!, k);
              const aBest = comparable && (m.lower ? va < vb : va > vb);
              const max = Math.max(Math.abs(va ?? 0), Math.abs(vb ?? 0)) || 1;
              const cell = (v: number | null, totals: SeasonTotals, key: "a" | "b", best: boolean) => (
                <span className={`side ${key}${comparable && !best ? " trails" : ""}`} style={{ "--side": `var(--series-${key === "a" ? 1 : 2})` } as React.CSSProperties}>
                  <span className={`v${best ? " best" : ""}`}>{show(totals, k)}{best && <span className="sr-only"> (leads)</span>}</span>
                  {/* A bar cannot show a negative plus-minus honestly, so that row has none. */}
                  <span className="track">{v !== null && k !== "pm" && <i style={{ width: `${(100 * v) / max}%` }} />}</span>
                </span>
              );
              return (
                <div key={k} title={m.name}>
                  {cell(va, left.totals!, "a", aBest)}<span>{m.label}</span>{cell(vb, right.totals!, "b", comparable && !aBest)}
                </div>
              );
            })}
          </div>
          {group.metrics.some((k) => METRICS[k].lower) && <p className="small muted">The leader in each row is highlighted. For turnovers and fouls, that is the lower number.</p>}
          </>
        ) : <p className="empty">{(left.totals ? b : a).name} has no {type === PLAYOFFS ? "playoff" : "regular-season"} games on record.</p>}
      </section>
    </>
  );
}
