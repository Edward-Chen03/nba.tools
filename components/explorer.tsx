"use client";
import { useMemo, useState } from "react";
import { AXIS_GROUPS, METRICS, format, isMetric, show, type LeagueRow, type MetricKey } from "@/lib/metrics";
import { searchKey } from "@/lib/search";
import { LeagueTable } from "./league-table";
import { Scatter, type Point } from "./scatter";

const MAX_STATS = 5;
type XAxis = MetricKey | "team" | "position";

function MetricSelect({ label, value, onChange, only, categories }: {
  label: string; value: string; onChange: (v: string) => void; only?: (k: MetricKey) => boolean; categories?: boolean;
}) {
  return (
    <label className="field">{label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {categories && <optgroup label="Group by"><option value="team">Team</option><option value="position">Position</option></optgroup>}
        {AXIS_GROUPS.map((g) => {
          const options = g.metrics.filter((k) => !only || only(k));
          return options.length > 0 && <optgroup key={g.label} label={g.label}>{options.map((k) => <option key={k} value={k}>{METRICS[k].name}</option>)}</optgroup>;
        })}
      </select>
    </label>
  );
}

const broadPosition = (p: string | null) => (p?.includes("C") ? "Center" : p?.includes("F") ? "Forward" : p?.includes("G") ? "Guard" : "Unknown");

export function Explorer({ rows, initial }: { rows: LeagueRow[]; initial: { x: string; y: string; gp: string; min: string; position: string } }) {
  const most = useMemo(() => Math.max(...rows.map((r) => r.gp)), [rows]);
  const number = (v: string, fallback: number) => (v !== "" && Number(v) >= 0 ? Number(v) : fallback);
  const [x, setX] = useState<XAxis>(isMetric(initial.x) || initial.x === "team" || initial.x === "position" ? (initial.x as XAxis) : "usg");
  const [y, setY] = useState<MetricKey[]>(() => {
    const asked = initial.y.split(",").filter(isMetric).slice(0, MAX_STATS);
    return asked.length && (asked.length === 1 || asked.every((k) => METRICS[k].addable)) ? asked : ["pts"];
  });
  const [minGames, setMinGames] = useState(number(initial.gp, Math.ceil(most * 0.4)));
  const [minMinutes, setMinMinutes] = useState(number(initial.min, 15));
  const [position, setPosition] = useState(initial.position);
  const [find, setFind] = useState("");

  /** Keeps the address bar in step so the view can be shared, without refetching the page. */
  const share = (changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    window.history.replaceState(null, "", `?${next}`);
  };
  const changeY = (next: MetricKey[]) => { setY(next); share({ y: next.join(",") }); };

  const shown = useMemo(
    () => rows.filter((r) => r.gp >= minGames && r.min / r.gp >= minMinutes && (!position || broadPosition(r.position) === position)),
    [rows, minGames, minMinutes, position]);

  const categories = useMemo(() => {
    if (x === "team") return [...new Set(shown.map((r) => r.teams.split(",").at(-1)!))].sort();
    if (x === "position") return ["Guard", "Forward", "Center"];
  }, [x, shown]);

  const points = useMemo(() => {
    const needle = searchKey(find);
    return shown.flatMap((r): Point[] => {
      const values = y.map((k) => METRICS[k].value(r));
      const category = x === "team" ? r.teams.split(",").at(-1)! : x === "position" ? broadPosition(r.position) : undefined;
      const px = category === undefined ? METRICS[x as MetricKey].value(r) : categories!.indexOf(category);
      if (px === null || px < 0 && category !== undefined || values.some((v) => v === null)) return [];
      const total = values.reduce<number>((a, v) => a + v!, 0);
      return [{
        id: r.player_id, name: r.name, x: px, y: total, highlight: needle.length > 1 && searchKey(r.name).includes(needle),
        rows: [
          ...y.map((k): [string, string] => [METRICS[k].label, show(r, k)]),
          ...(y.length > 1 ? [["Total", format(total, 1)] as [string, string]] : []),
          category === undefined ? [METRICS[x as MetricKey].label, show(r, x as MetricKey)] : [x === "team" ? "Team" : "Position", category],
          ["Games", String(r.gp)],
        ],
      }];
    });
  }, [shown, x, y, find, categories]);

  const addable = METRICS[y[0]].addable;
  const yLabel = y.length === 1 ? METRICS[y[0]].name : `${y.map((k) => METRICS[k].label).join(" + ")} per game`;
  const xLabel = x === "team" ? "Team" : x === "position" ? "Position" : METRICS[x].name;
  const columns = [...new Set<MetricKey>([...y, ...(categories ? [] : [x as MetricKey]), "gp", "min"])];

  return (
    <>
      <div className="section">
        <div className="controls">
          {y.map((k, i) => (
            <div key={i} className="controls" style={{ gap: 4 }}>
              <MetricSelect label={i ? "plus" : "Vertical axis"} value={k} only={i || y.length > 1 ? (m) => !!METRICS[m].addable && (m === k || !y.includes(m)) : undefined}
                onChange={(v) => changeY(y.map((old, j) => (j === i ? (v as MetricKey) : old)))} />
              {i > 0 && <button type="button" className="btn icon" aria-label={`Remove ${METRICS[k].name}`} onClick={() => changeY(y.filter((_, j) => j !== i))}>×</button>}
            </div>
          ))}
          {addable && y.length < MAX_STATS && (
            <button type="button" className="btn" onClick={() => changeY([...y, (["pts", "reb", "ast", "stl", "blk"] as const).find((k) => !y.includes(k)) ?? "tpm"])}>Add a stat</button>
          )}
          <MetricSelect label="Horizontal axis" value={x} categories onChange={(v) => { setX(v as XAxis); share({ x: v }); }} />
        </div>
        <div className="controls">
          <label className="field">Min. games<input type="number" min={0} max={most} value={minGames} onChange={(e) => { setMinGames(+e.target.value); share({ gp: e.target.value }); }} /></label>
          <label className="field">Min. minutes<input type="number" min={0} max={48} value={minMinutes} onChange={(e) => { setMinMinutes(+e.target.value); share({ min: e.target.value }); }} /></label>
          <label className="field">Position
            <select value={position} onChange={(e) => { setPosition(e.target.value); share({ position: e.target.value }); }}>
              <option value="">All positions</option><option value="Guard">Guards</option><option value="Forward">Forwards</option><option value="Center">Centers</option>
            </select>
          </label>
          <label className="field">Highlight a player<input type="search" placeholder="Name" value={find} onChange={(e) => setFind(e.target.value)} /></label>
        </div>
      </div>
      {points.length ? (
        <>
          <div className="panel"><Scatter points={points} xLabel={xLabel} yLabel={yLabel} categories={categories} /></div>
          <section className="section">
            <h2>{points.length} players</h2>
            <LeagueTable key={y.join()} rows={shown} metrics={columns} sort={y[0]} sum={y.length > 1 ? y : undefined} />
          </section>
        </>
      ) : <p className="empty">No players meet these minimums. Lower the games or minutes.</p>}
    </>
  );
}
