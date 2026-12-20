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
