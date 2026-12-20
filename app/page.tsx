import Link from "next/link";
import { Face } from "@/components/face";
import { LeagueTable } from "@/components/league-table";
import { Scores } from "@/components/scores";
import { formatDate, longDate } from "@/lib/dates";
import { METRICS, show, type MetricKey } from "@/lib/metrics";
import { getGamesOn, getLastPlayedDate, getLeague, getSeasons, today } from "@/lib/queries";
import { REGULAR, seasonLabel } from "@/lib/season";

export const revalidate = 1800;

const LEADERS: MetricKey[] = ["pts", "reb", "ast", "stl", "blk", "tpm"];

export default async function Home() {
  const [[season], lastPlayed] = await Promise.all([getSeasons(), getLastPlayedDate()]);
  if (!season || !lastPlayed) return <p className="empty">No data yet. Run <code>npm run backfill</code>, then <code>npm run ingest</code>.</p>;
  const date = today();
  const [league, recent, slate] = await Promise.all([getLeague(season, REGULAR), getGamesOn(lastPlayed), getGamesOn(date)]);
  // The league's own rule for per-game leaders: appear in 70% of your team's games.
  const qualified = league.filter((r) => r.gp >= 0.7 * Math.max(...league.map((x) => x.gp)));

  return (
    <>
      <h1>{seasonLabel(season)} season</h1>

      <section className="section">
        <div className="head"><h2>Scores from {longDate(lastPlayed)}</h2><Link href="/games">All games</Link></div>
        <Scores games={recent} />
      </section>

      {date !== lastPlayed && slate.length > 0 && (
        <section className="section">
          <h2>Today, {formatDate(date)}</h2>
          <Scores games={slate} />
        </section>
      )}

      <section className="section">
        <h2>Per-game leaders</h2>
        <div className="leaders">
          {LEADERS.map((k) => (
            <div key={k} className="leader">
              <h3>{METRICS[k].name.replace(" per game", "").replace(" made", "")}</h3>
              <ol>
                {[...qualified].sort((a, b) => METRICS[k].value(b)! - METRICS[k].value(a)!).slice(0, 5).map((r, i) => (
                  <li key={r.player_id}><Face name={r.name} src={r.headshot} size={i ? 28 : 44} /><Link href={`/players/${r.player_id}`}>{r.name}</Link><b>{show(r, k)}</b></li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="head">
          <div><h2>All-around production</h2><p>Points, rebounds and assists combined. Players in at least 70% of games.</p></div>
          <Link href="/explorer">Build your own ranking</Link>
        </div>
        <LeagueTable rows={qualified} sort="pra" metrics={["pra", "pts", "reb", "ast", "stl", "blk", "tov", "ts", "usg", "gp", "min"]} />
      </section>
    </>
  );
}
