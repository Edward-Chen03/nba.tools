import type { Metadata } from "next";
import Link from "next/link";
import { ColumnsChart } from "@/components/columns-chart";
import { ForesightForm } from "@/components/foresight-form";
import { addDays } from "@/lib/season";
import { formatDate, tipOff } from "@/lib/dates";
import {
  atLeast, distribution, opponentFactor, parseStats, project, statName, statValue, type Context,
} from "@/lib/foresight";
import { integer, text } from "@/lib/params";
import { getAllowed, getNextGame, getPlayer, getRecentGames, getSeasons, today } from "@/lib/queries";

export const metadata: Metadata = { title: "Foresight", description: "The chance a player reaches a stat line in their next game." };

const SIDES = { over: "or more", under: "or fewer", exactly: "exactly" } as const;
type Side = keyof typeof SIDES;
const MIN_GAMES = 10;

/**
 * In the backtest, very low and very high chances were overconfident, more so for combinations.
 * Past these points the page shows only a limit.
 */
function percent(p: number, side: Side, combined: boolean) {
  if (side === "exactly") return p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`;
  const [low, high] = combined ? [20, 80] : [10, 85];
  const n = Math.round(p * 100);
  return n < low ? `<${low}%` : n > high ? `>${high}%` : `${n}%`;
}

export default async function Foresight({ searchParams }: PageProps<"/foresight">) {
  const params = await searchParams;
  const player = await getPlayer(integer(params.player, 0));
  const asked = parseStats(text(params.stat));
  const stats = asked.length ? asked : parseStats("pts");
  const name = statName(stats), unit = name.toLowerCase();
  const side: Side = text(params.side) in SIDES ? (text(params.side) as Side) : "over";
  const line = text(params.line) ? Math.min(200, Math.max(0, integer(params.line, 0))) : null;

  const page = (result: React.ReactNode) => (
    <>
      <div>
        <h1>Foresight</h1>
        <p className="muted" style={{ maxWidth: "62ch" }}>The chance a player reaches a number in their next game, from recent form, the opponent, venue and rest.</p>
      </div>
      <ForesightForm asked={{ player: player && { id: player.id, name: player.name }, stats, side, line: line === null ? "" : String(line) }}>{result}</ForesightForm>
    </>
  );
  if (!player || line === null) return page(<p className="empty">Choose a player, one or more stats and a line, then press Calculate.</p>);

  const date = today();
  const [games, [season], next] = await Promise.all([
    getRecentGames(player.id, 100), getSeasons(), player.team_id ? getNextGame(player.team_id, date) : null,
  ]);
  if (games.length < MIN_GAMES) {
    return page(<p className="empty">{player.name} has played {games.length} {games.length === 1 ? "game" : "games"}. A projection needs at least {MIN_GAMES}.</p>);
  }

  const home = next ? next.home_id === player.team_id : true;
  const context: Context = { home, backToBack: false, opponentFactor: 1 };
  const opponent = next ? (home ? next.away : next.home) : null;
  if (next) {
    const allowed = await getAllowed(season);
    const total = (r: (typeof allowed)[number]) => statValue(r, stats);
    const them = allowed.find((r) => r.opp_id === (home ? next.away_id : next.home_id));
    const league = allowed.reduce((a, r) => a + total(r), 0) / Math.max(1, allowed.reduce((a, r) => a + r.games, 0));
    if (them) context.opponentFactor = opponentFactor(total(them), them.games, league);
    context.backToBack = games[0].date === addDays(next.date, -1);
  }

  const projection = project([...games].reverse(), stats, context);
  const { alpha } = projection;
  const shown = (n: number) => percent(chance(n), side, stats.length > 1);
  const chance = (n: number) => {
    const over = atLeast(projection.mean, alpha, n), above = atLeast(projection.mean, alpha, n + 1);
    return side === "over" ? over : side === "under" ? 1 - above : over - above;
  };
  const meets = (v: number) => (side === "over" ? v >= line : side === "under" ? v <= line : v === line);
  const phrase = side === "exactly" ? `exactly ${line}` : `${line} ${SIDES[side]}`;

  let reach = Math.max(line + 1, Math.ceil(projection.mean * 2) + 2);
  while (reach > line + 1 && atLeast(projection.mean, alpha, reach) < 0.01) reach--;
  const spread = distribution(projection.mean, alpha, reach);

  const recent = games.slice(0, 10).reverse();
  const hits = recent.filter((g) => meets(statValue(g, stats))).length;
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
          <p><b>{player.name}</b>, {phrase} {unit}</p>
          <p className="chance">{shown(line)}</p>
          <p className="muted">Projected {unit}: <b style={{ color: "var(--ink)" }}>{projection.mean.toFixed(1)}</b></p>
          {next && <p className="muted"><Link href={`/games/${next.id}`}>{home ? "vs" : "at"} {opponent}, {formatDate(next.date)}, {tipOff(next.start_utc)}</Link></p>}
        </div>
        <ColumnsChart unit="%" height={230} label={`Chance of each ${name} total`}
          columns={spread.map((p, v) => ({ label: String(v), value: p * 100, strong: meets(v), title: `${v} ${unit}`, rows: [["Chance", `${(p * 100).toFixed(1)}%`]] }))} />
      </section>

      <section className="section">
        <div className="head"><h2>Last 10 games</h2><span className="muted">{hits} of 10 with {phrase}</span></div>
        <div className="panel">
          <ColumnsChart label={`${player.name}, ${name} in the last 10 games`} reference={{ value: line, label: `Line ${line}` }}
            columns={recent.map((g) => ({
              label: formatDate(g.date, { month: "numeric", day: "numeric" }), value: statValue(g, stats), strong: meets(statValue(g, stats)), title: `${g.home ? "vs" : "at"} ${g.opp}, ${formatDate(g.date)}`,
              rows: [[name, String(statValue(g, stats))], ["Minutes", String(g.min)]],
            }))} />
        </div>
      </section>

      <div className="columns">
        <section className="section">
          <h2>Other lines</h2>
          <div className="table">
            <table>
              <thead><tr><th className="l">Line</th><th>Chance</th><th>Last 10</th></tr></thead>
              <tbody>
                {ladder.map((n) => (
                  <tr key={n}>
                    <td className="l">{n === line ? <b>{n}</b> : <Link href={`/foresight?player=${player.id}&stat=${stats.join()}&side=${side}&line=${n}`} scroll={false}>{n}</Link>} <span className="muted">{side !== "exactly" && SIDES[side]}</span></td>
                    <td><b>{shown(n)}</b></td>
                    <td>{recent.filter((g) => { const v = statValue(g, stats); return side === "over" ? v >= n : side === "under" ? v <= n : v === n; }).length}</td>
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
                <tr><td className="l">{stats.length > 1 ? "Combined total" : name} per 36 minutes</td><td>{(projection.perMinute * 36).toFixed(1)}</td></tr>
                {opponent && <tr><td className="l">{opponent} defense against {stats.length > 1 ? "these stats" : "this stat"}</td><td>{effect(context.opponentFactor)}</td></tr>}
                <tr><td className="l">{home ? "At home" : "On the road"}</td><td>{home ? "+1.0%" : "−1.0%"}</td></tr>
                {context.backToBack && <tr><td className="l">Second night of a back-to-back</td><td>−1.5%</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="small muted">
            Minutes and scoring rates weigh recent games most. On 27,776 player-games from 2025-26 and early 2026-27 that the model had not seen, single-stat
            events it gave a 65% chance happened 65% of the time. For combinations, checked on 4,630 of those games, it was 63%. Very high and low chances were less accurate, so they are shown
            only as limits. It does not know about teammates&apos; injuries. For interest, not betting.
          </p>
        </section>
      </div>
    </>,
  );
}
