import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CareerTable } from "@/components/career-table";
import { ColumnsChart } from "@/components/columns-chart";
import { Portrait } from "@/components/face";
import { ParamSelect } from "@/components/params";
import { age, formatDate } from "@/lib/dates";
import { gameScore, show, type MetricKey } from "@/lib/metrics";
import { integer } from "@/lib/params";
import { getGameLog, getPlayer, getPlayerSeasons, today, type PlayerGame } from "@/lib/queries";
import { CUP_FINAL, PLAYOFFS, PLAY_IN, REGULAR, seasonLabel } from "@/lib/season";

async function load(params: PageProps<"/players/[id]">["params"]) {
  const id = Number((await params).id);
  const player = Number.isSafeInteger(id) ? await getPlayer(id) : null;
  if (!player) notFound();
  return player;
}

export async function generateMetadata({ params }: PageProps<"/players/[id]">): Promise<Metadata> {
  const p = await load(params);
  return { title: p.name, description: `${p.name} career statistics, advanced numbers and game log.` };
}

const TYPES: Record<number, string> = { [PLAYOFFS]: "Playoffs", [PLAY_IN]: "Play-in", [CUP_FINAL]: "Cup final" };
const FIGURES: MetricKey[] = ["pts", "reb", "ast", "ts"];
const pct = (made: number, tried: number) => (tried ? ((100 * made) / tried).toFixed(1) : "–");

function GameLog({ games }: { games: PlayerGame[] }) {
  return (
    <div className="table" style={{ maxHeight: 620, overflowY: "auto" }}>
      <table>
        <thead>
          <tr><th className="l stick">Date</th><th className="l">Opponent</th><th className="l">Result</th>
            {["MIN", "PTS", "REB", "AST", "STL", "BLK", "TOV", "FG", "FG%", "3P", "3P%", "FT", "FT%", "ORB", "DRB", "PF", "+/-", "GmSc"].map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {games.map((g) => {
            const won = g.own_score > g.opp_score;
            return (
              <tr key={g.game_id}>
                <td className="l stick"><Link href={`/games/${g.game_id}`}>{formatDate(g.date)}</Link></td>
                <td className="l">{g.home ? "vs" : "at"} {g.opp}{TYPES[g.type] && <span className="muted small"> {TYPES[g.type]}</span>}{!g.starter && <span className="muted small"> bench</span>}</td>
                <td className="l"><span className={won ? "win" : "loss"}>{won ? "W" : "L"}</span> {g.own_score}-{g.opp_score}</td>
                <td>{g.min}</td><td><b>{g.pts}</b></td><td>{g.reb}</td><td>{g.ast}</td><td>{g.stl}</td><td>{g.blk}</td><td>{g.tov}</td>
                <td>{g.fgm}-{g.fga}</td><td>{pct(g.fgm, g.fga)}</td><td>{g.tpm}-{g.tpa}</td><td>{pct(g.tpm, g.tpa)}</td><td>{g.ftm}-{g.fta}</td><td>{pct(g.ftm, g.fta)}</td>
                <td>{g.orb}</td><td>{g.drb}</td><td>{g.pf}</td><td>{g.pm === null ? "–" : g.pm > 0 ? `+${g.pm}` : g.pm}</td><td>{gameScore(g).toFixed(1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function PlayerPage({ params, searchParams }: PageProps<"/players/[id]">) {
  const player = await load(params);
  const rows = await getPlayerSeasons(player.id);
  const seasons = [...new Set(rows.map((r) => r.season))].reverse();
  const asked = integer((await searchParams).season, 0);
  const season = seasons.includes(asked) ? asked : seasons[0];
  const games = season ? await getGameLog(player.id, season) : [];
  const regular = rows.filter((r) => r.type === REGULAR);
  const latest = regular[regular.length - 1];
  const facts: [string, string | null][] = [
    ["Position", player.position],
    ["Age", player.birth_date && player.active ? String(age(player.birth_date, today())) : null],
    ["Height", player.height_in ? `${Math.floor(player.height_in / 12)}′${player.height_in % 12}″` : null],
    ["Weight", player.weight_lb ? `${player.weight_lb} lb` : null],
    ["College", player.college],
  ];

  return (
    <>
      <div className="hero" style={player.team_color ? ({ "--team": player.team_color } as React.CSSProperties) : undefined}>
        <Portrait name={player.name} src={player.headshot} />
        <div>
          <p className="muted">{player.team_name ? `${player.team_name}${player.jersey ? ` #${player.jersey}` : ""}` : player.last_season ? `Last played ${seasonLabel(player.last_season)}` : "Not on a roster"}</p>
          <h1>{player.name}</h1>
          <div className="facts">
            {facts.map(([k, v]) => v && <span key={k}>{k} <b>{v}</b></span>)}
            {player.injury && <span>Status <b className="loss">{player.injury}</b></span>}
          </div>
        </div>
        {latest && (
          <div>
            <div className="figures">{FIGURES.map((k) => <div className="figure" key={k}><b>{show(latest, k)}</b><span className="small muted">{k.toUpperCase()}{k === "ts" && "%"}</span></div>)}</div>
            <p className="small muted" style={{ marginTop: 4 }}>{seasonLabel(latest.season)} regular season, {latest.gp} games</p>
          </div>
        )}
      </div>

      {rows.length === 0 && <p className="empty">{player.name} has not played in an NBA game yet.</p>}

      {rows.length > 0 && (
        <div className="controls">
          <Link className="btn" href={`/compare?a=${player.id}`}>Compare with another player</Link>
          {!!player.active && <Link className="btn" href={`/foresight?player=${player.id}`}>Project the next game</Link>}
        </div>
      )}

      {regular.length > 1 && (
        <section className="section">
          <h2>Points per game by season</h2>
          <div className="panel">
            <ColumnsChart label={`${player.name}, points per game by season`}
              columns={regular.map((r) => ({
                label: `’${String(r.season % 100).padStart(2, "0")}`, value: r.pts / r.gp, strong: true, title: `${seasonLabel(r.season)}, ${r.teams.replaceAll(",", ", ")}`,
                rows: [["Points", show(r, "pts")], ["Rebounds", show(r, "reb")], ["Assists", show(r, "ast")], ["True shooting", `${show(r, "ts")}%`], ["Games", String(r.gp)]],
              }))} />
          </div>
        </section>
      )}

      {rows.length > 0 && <CareerTable rows={rows} />}

      {season && (
        <section className="section">
          <div className="head">
            <h2>Game log</h2>
            <ParamSelect label="Season" param="season" value={season} options={seasons.map((s) => ({ value: s, label: seasonLabel(s) }))} />
          </div>
          <GameLog games={games} />
        </section>
      )}
    </>
  );
}
