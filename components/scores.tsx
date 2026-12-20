import Link from "next/link";
import { tipOff } from "@/lib/dates";
import type { Game } from "@/lib/queries";
import { TeamLogo } from "./face";

function status(g: Game) {
  if (g.status === "final") return "Final";
  if (g.status === "scheduled") return tipOff(g.start_utc);
  return g.status === "postponed" ? "Postponed" : "In progress, box score tomorrow";
}

export function Scores({ games }: { games: Game[] }) {
  return (
    <div className="scores">
      {games.map((g) => {
        const homeWon = (g.home_score ?? 0) > (g.away_score ?? 0);
        const side = (name: string, logo: string | null, score: number | null, won: boolean) => (
          <div className={g.status === "final" && !won ? "lost" : undefined}><TeamLogo src={logo} /><span>{name}</span><b>{score}</b></div>
        );
        return (
          <Link key={g.id} href={`/games/${g.id}`} className="score">
            {side(g.away, g.away_logo, g.away_score, !homeWon)}
            {side(g.home, g.home_logo, g.home_score, homeWon)}
            <span className="small muted">{status(g)}{g.note && `, ${g.note}`}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** One game per row, for a full day. */
export function GameList({ games }: { games: Game[] }) {
  return (
    <ul className="gamelist">
      {games.map((g) => {
        const final = g.status === "final";
        const homeWon = (g.home_score ?? 0) > (g.away_score ?? 0);
        const team = (side: string, name: string, abbr: string, logo: string | null, won: boolean) => (
          <span className={`${side}${final ? (won ? " won" : " lost") : ""}`}>
            <TeamLogo src={logo} /><span className="full">{name}</span><span className="abbr">{abbr}</span>
          </span>
        );
        return (
          <li key={g.id}>
            <Link href={`/games/${g.id}`}>
              {team("away", g.away_name, g.away, g.away_logo, !homeWon)}
              {final
                ? <span className="result"><span className={homeWon ? "lost" : "won"}>{g.away_score}</span><i>–</i><span className={homeWon ? "won" : "lost"}>{g.home_score}</span></span>
                : <span className="result muted">at</span>}
              {team("home", g.home_name, g.home, g.home_logo, homeWon)}
              <span className="small muted when">{status(g)}{g.note && `, ${g.note}`}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
