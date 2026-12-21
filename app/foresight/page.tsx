import type { Metadata } from "next";
import Link from "next/link";
import { ColumnsChart } from "@/components/columns-chart";
import { ForesightForm } from "@/components/foresight-form";
import { addDays } from "@/lib/season";
import { formatDate, tipOff } from "@/lib/dates";
import {
  DOUBLE_STATS, MILESTONES, STAT_NAMES, distribution, doubleFigures, doublesDistribution, isMilestone, opponentFactor,
  parseStats, project, statName, statValue, type Context, type Milestone, type StatKey, type StatLine,
} from "@/lib/foresight";
import { integer, text } from "@/lib/params";
import { getAllowed, getNextGame, getPlayer, getRecentGames, getSeasons, today } from "@/lib/queries";
import { MatchupView } from "./matchup-view";

export const metadata: Metadata = { title: "Foresight", description: "The chance a player reaches a stat line in their next game, or a team wins a head-to-head game." };

function Header({ teams }: { teams: boolean }) {
  return (
    <div>
      <h1>Foresight</h1>
      <p className="muted" style={{ maxWidth: "62ch" }}>
        {teams
          ? "The chance one team beats another, from ratings built on every result this season, home court and rest."
          : "The chance a player reaches a number in their next game, from recent form, the opponent, venue and rest."}
      </p>
      <nav className="tabs" aria-label="What to predict" style={{ marginTop: 14 }}>
        <Link href="/foresight" aria-current={teams ? undefined : "page"}>Player</Link>
        <Link href="/foresight?view=teams" aria-current={teams ? "page" : undefined}>Team vs team</Link>
      </nav>
    </div>
  );
}

type Side = "over" | "under" | "exactly";
/** "25 or more", "over 24.5" */
const describe = (side: Side, n: number) =>
  side === "exactly" ? `exactly ${n}` : Number.isInteger(n) ? `${n} or ${side === "over" ? "more" : "fewer"}` : `${side} ${n}`;
const meets = (side: Side, value: number, n: number) => (side === "over" ? value >= n : side === "under" ? value <= n : value === n);
const MIN_GAMES = 10;

/**
 * In the backtest, very low and very high chances were overconfident, more so for combinations.
 * Past these points the page shows only a limit.
 */
function percent(p: number, kind: "exactly" | "milestone" | "single" | "combined") {
  if (kind === "exactly" || (kind === "milestone" && p <= 0.8)) return p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`;
  const [low, high] = kind !== "single" ? [20, 80] : [10, 85];
  const n = Math.round(p * 100);
  return n < low ? `<${low}%` : n > high ? `>${high}%` : `${n}%`;
}

export default async function Foresight({ searchParams }: PageProps<"/foresight">) {
  const params = await searchParams;
  if (text(params.view) === "teams") {
    return <><Header teams /><MatchupView params={params} /></>;
  }
  const player = await getPlayer(integer(params.player, 0));
  const askedStat = text(params.stat);
  const milestone: Milestone | null = isMilestone(askedStat) ? askedStat : null;
  const parsed = parseStats(askedStat).slice(0, 6);
  const stats: StatKey[] = parsed.length ? parsed : ["pts"];
  const name = milestone ? "Stats in double figures" : statName(stats);
  const askedSide = text(params.side);
  const side: Side = !milestone && (askedSide === "under" || askedSide === "exactly") ? askedSide : "over";
  // Lines come in halves, as in sportsbooks. A milestone is the question "are two (or three, or four) stats in double figures?"
  const typed = text(params.line).trim() ? Number(text(params.line)) : NaN;
  const line = milestone ? MILESTONES[milestone].need
    : Number.isFinite(typed) ? Math.min(200, Math.max(0, side === "exactly" ? Math.round(typed) : Math.round(typed * 2) / 2)) : null;

  const page = (result: React.ReactNode) => (
    <>
      <Header teams={false} />
      <ForesightForm asked={{ player: player && { id: player.id, name: player.name }, stats, milestone, side, line: milestone || line === null ? "" : String(line) }}>{result}</ForesightForm>
    </>
  );
  if (!player || line === null) return page(<p className="empty">Choose a player, what to predict and a line, then press Calculate.</p>);

  const date = today();
  const [games, [season], next] = await Promise.all([
    getRecentGames(player.id, 100), getSeasons(), player.team_id ? getNextGame(player.team_id, date) : null,
  ]);
  if (games.length < MIN_GAMES) {
    return page(<p className="empty">{player.name} has played {games.length} {games.length === 1 ? "game" : "games"}. A projection needs at least {MIN_GAMES}.</p>);
  }

  const home = next ? next.home_id === player.team_id : true;
  const opponent = next ? (home ? next.away : next.home) : null;
  const allowed = next ? await getAllowed(season) : [];
  const backToBack = !!next && games[0].date === addDays(next.date, -1);
  const contextFor = (keys: readonly StatKey[]): Context => {
    const them = allowed.find((r) => r.opp_id === (home ? next?.away_id : next?.home_id));
    const league = allowed.reduce((a, r) => a + statValue(r, keys), 0) / Math.max(1, allowed.reduce((a, r) => a + r.games, 0));
    return { home, backToBack, opponentFactor: them ? opponentFactor(statValue(them, keys), them.games, league) : 1 };
  };
  const history = [...games].reverse();
  const projectionFor = (keys: readonly StatKey[]) => project(history, keys, contextFor(keys));

  const projection = projectionFor(stats);
  const parts = milestone ? DOUBLE_STATS.map((k) => ({ key: k, ...projectionFor([k]) })) : [];
  /** The chance of each whole number, long enough that the rest is negligible. */
  const full = milestone ? doublesDistribution(parts) : distribution(projection.mean, projection.alpha, Math.max(210, Math.ceil(projection.mean * 4)));
  const valueOf = (g: Omit<StatLine, "min">) => (milestone ? doubleFigures(g) : statValue(g, stats));
  // Whichever side is asked, add up the part of the distribution that has no long tail cut off.
  const chance = (n: number) => {
    const sum = (from: Side) => full.reduce((a, p, v) => a + (meets(from, v, n) ? p : 0), 0);
    return side === "over" ? Math.max(0, 1 - full.reduce((a, p, v) => a + (v < n ? p : 0), 0)) : sum(side);
  };
  const shown = (n: number) => percent(chance(n), milestone ? "milestone" : side === "exactly" ? side : stats.length > 1 ? "combined" : "single");
  const phrase = describe(side, line);
  const target = milestone ? `a ${MILESTONES[milestone].name.toLowerCase()}` : phrase;

  let reach = milestone ? full.length - 1 : Math.min(full.length - 1, Math.max(Math.ceil(line) + 1, Math.ceil(projection.mean * 2) + 2));
  while (!milestone && reach > line + 1 && full.slice(reach).reduce((a, p) => a + p, 0) < 0.01) reach--;
  const spread = full.slice(0, reach + 1);

  const recent = games.slice(0, 10).reverse();
  const hits = recent.filter((g) => meets(side, valueOf(g), line)).length;
  const step = line >= 15 ? 5 : line >= 6 ? 2 : 1;
  const ladder = [-3, -2, -1, 0, 1, 2, 3].map((i) => line + i * step).filter((n) => n >= 0);
  const effect = (f: number) => `${f >= 1 ? "+" : "−"}${Math.abs((f - 1) * 100).toFixed(1)}%`;

  return page(
    <>
      {(player.injury || !next) && (
        <p className="notice">
          {player.injury && `${player.name} is listed as ${player.injury.toLowerCase()}. This projection assumes they play. `}
          {!next && "No upcoming game is scheduled, so this assumes an average opponent at home."}
        </p>
      )}
      <section className="panel answer">
        <div>
          <p><b>{player.name}</b>, {target}{!milestone && ` ${name.toLowerCase()}`}</p>
          <p className="chance">{shown(line)}</p>
          {milestone
            ? <p className="muted">10 or more in at least {{ dd: "two", td: "three", qd: "four" }[milestone]} of points, rebounds, assists, steals and blocks</p>
            : <p className="muted">Projected {name.toLowerCase()}: <b style={{ color: "var(--ink)" }}>{projection.mean.toFixed(1)}</b></p>}
          {next && <p className="muted"><Link href={`/games/${next.id}`}>{home ? "vs" : "at"} {opponent}, {formatDate(next.date)}, {tipOff(next.start_utc)}</Link></p>}
        </div>
        <ColumnsChart unit="%" height={230} label={milestone ? "Chance of each number of stats in double figures" : `Chance of each ${name} total`}
          columns={spread.map((p, v) => ({ label: String(v), value: p * 100, strong: meets(side, v, line), title: `${v} ${name.toLowerCase()}`, rows: [["Chance", `${(p * 100).toFixed(1)}%`]] }))} />
      </section>

      <section className="section">
        <div className="head"><h2>Last 10 games</h2><span className="muted">{hits} of 10 {Number.isInteger(line) ? "with " : ""}{target}</span></div>
        <div className="panel">
          <ColumnsChart label={`${player.name}, ${name} in the last 10 games`} reference={{ value: line, label: milestone ? MILESTONES[milestone].name : `Line ${line}` }}
            columns={recent.map((g) => ({
              label: formatDate(g.date, { month: "numeric", day: "numeric" }), value: valueOf(g), strong: meets(side, valueOf(g), line), title: `${g.home ? "vs" : "at"} ${g.opp}, ${formatDate(g.date)}`,
              rows: [[milestone ? "Double figures" : name, String(valueOf(g))], ...(milestone ? [["Pts / reb / ast", `${g.pts} / ${g.reb} / ${g.ast}`] as [string, string]] : []), ["Minutes", String(g.min)]],
            }))} />
        </div>
      </section>

      <div className="columns">
        <section className="section">
          <h2>{milestone ? "Milestones" : "Other lines"}</h2>
          <div className="table">
            <table>
              <thead><tr><th className="l">{milestone ? "Milestone" : "Line"}</th><th>Chance</th><th>Last 10</th></tr></thead>
              <tbody>
                {milestone
                  ? (Object.entries(MILESTONES) as [Milestone, (typeof MILESTONES)[Milestone]][]).map(([key, m]) => (
                    <tr key={key}>
                      <td className="l">{key === milestone ? <b>{m.name}</b> : <Link href={`/foresight?player=${player.id}&stat=${key}`} scroll={false}>{m.name}</Link>}</td>
                      <td><b>{shown(m.need)}</b></td>
                      <td>{recent.filter((g) => valueOf(g) >= m.need).length}</td>
                    </tr>
                  ))
                  : ladder.map((n) => (
                    <tr key={n}>
                      <td className="l">{n === line ? <b>{describe(side, n)}</b> : <Link href={`/foresight?player=${player.id}&stat=${stats.join()}&side=${side}&line=${n}`} scroll={false}>{describe(side, n)}</Link>}</td>
                      <td><b>{shown(n)}</b></td>
                      <td>{recent.filter((g) => meets(side, valueOf(g), n)).length}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="section">
          <h2>How the projection is built</h2>
          <div className="table">
            <table>
              <tbody>
                <tr><td className="l">Expected minutes</td><td>{projection.minutes.toFixed(1)}</td></tr>
                {parts.map((p) => <tr key={p.key}><td className="l">Projected {STAT_NAMES[p.key].toLowerCase()}</td><td>{p.mean.toFixed(1)}</td></tr>)}
                {!milestone && <tr><td className="l">{stats.length > 1 ? "Combined total" : name} per 36 minutes</td><td>{(projection.perMinute * 36).toFixed(1)}</td></tr>}
                {!milestone && opponent && <tr><td className="l">{opponent} defense against {stats.length > 1 ? "these stats" : "this stat"}</td><td>{effect(contextFor(stats).opponentFactor)}</td></tr>}
                <tr><td className="l">{home ? "At home" : "On the road"}</td><td>{home ? "+1.0%" : "−1.0%"}</td></tr>
                {backToBack && <tr><td className="l">Second night of a back-to-back</td><td>−1.5%</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="small muted">
            Recent games count for more. {milestone
              ? "On 27,776 player-games from 2025-26 and early 2026-27 that the model had not seen, double-doubles it gave a 35% chance happened 36% of the time. Triple-doubles are rare, so their chances are less certain, and there has been only one quadruple-double in these records since 1993-94."
              : "On 27,776 player-games from 2025-26 and early 2026-27 that the model had not seen, single-stat events it gave a 65% chance happened 64% of the time. For combinations, checked on 2,778 of those games, it was 63%. Very high and low chances were less accurate, so they are shown only as limits."}
            {" "}It does not know about teammates&apos; injuries. For interest, not betting.
          </p>
        </section>
      </div>
    </>,
  );
}
