import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TeamLogo } from "@/components/face";
import { longDate, tipOff } from "@/lib/dates";
import { gameScore } from "@/lib/metrics";
import { getBoxScore, getGame, type BoxRow } from "@/lib/queries";

export const revalidate = 1800;
export const generateStaticParams = () => [];

async function load({ params }: PageProps<"/games/[id]">) {
  const id = Number((await params).id);
  const game = Number.isSafeInteger(id) ? await getGame(id) : null;
  if (!game) notFound();
  return game;
}

export async function generateMetadata(props: PageProps<"/games/[id]">): Promise<Metadata> {
  const g = await load(props);
  return { title: `${g.away} at ${g.home}, ${g.date}` };
}

const SUMS = ["min", "fgm", "fga", "tpm", "tpa", "ftm", "fta", "orb", "drb", "reb", "ast", "stl", "blk", "tov", "pf", "pts"] as const;

function Team({ name, rows }: { name: string; rows: BoxRow[] }) {
  const t = Object.fromEntries(SUMS.map((k) => [k, rows.reduce((a, r) => a + r[k], 0)])) as Record<(typeof SUMS)[number], number>;
  const cells = (r: typeof t) => (
    <>
      <td>{r.min}</td><td><b>{r.pts}</b></td><td>{r.reb}</td><td>{r.ast}</td><td>{r.stl}</td><td>{r.blk}</td><td>{r.tov}</td>
      <td>{r.fgm}-{r.fga}</td><td>{r.tpm}-{r.tpa}</td><td>{r.ftm}-{r.fta}</td><td>{r.orb}</td><td>{r.drb}</td><td>{r.pf}</td>
    </>
  );
  return (
    <section className="section">
      <h2>{name}</h2>
      <div className="table">
        <table>
          <thead><tr><th className="l stick">Player</th>{["MIN", "PTS", "REB", "AST", "STL", "BLK", "TOV", "FG", "3P", "FT", "ORB", "DRB", "PF", "+/-", "GmSc"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.player_id}>
                <td className="l stick"><Link href={`/players/${r.player_id}`}>{r.name}</Link>{!!r.starter && <span className="muted small"> starter</span>}</td>
                {cells(r)}<td>{r.pm === null ? "–" : r.pm > 0 ? `+${r.pm}` : r.pm}</td><td>{gameScore(r).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td className="l stick">Total</td>{cells(t)}<td /><td /></tr></tfoot>
        </table>
      </div>
    </section>
  );
}

export default async function GamePage(props: PageProps<"/games/[id]">) {
  const game = await load(props);
  const box = await getBoxScore(game.id);
  const final = game.status === "final";
  return (
    <>
      <div>
        <Link href={`/games?date=${game.date}`} className="small">All games this day</Link>
        <h1 style={{ margin: "10px 0 8px", display: "flex", flexWrap: "wrap", gap: "6px 18px", alignItems: "center" }}>
          <TeamLogo src={game.away_logo} size={48} />{game.away}{final && ` ${game.away_score}`}
          <span className="muted">{final ? "–" : "at"}</span>
          {final && `${game.home_score} `}{game.home}<TeamLogo src={game.home_logo} size={48} />
        </h1>
        <p className="muted">
          {longDate(game.date)}{game.status === "scheduled" && `, ${tipOff(game.start_utc)}`}{game.status === "postponed" && ", postponed"}{game.note && `. ${game.note}`}
        </p>
      </div>
      {box.length ? (
        <>
          <Team name={game.away_name} rows={box.filter((r) => r.team_id === game.away_id)} />
          <Team name={game.home_name} rows={box.filter((r) => r.team_id === game.home_id)} />
        </>
      ) : (
        <p className="empty">{final ? "No box score is available for this game." : "The box score will be here the morning after the game."}</p>
      )}
    </>
  );
}
