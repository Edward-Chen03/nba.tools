import type { Metadata } from "next";
import Link from "next/link";
import { DatePicker } from "@/components/date-picker";
import { GameList } from "@/components/scores";
import { longDate } from "@/lib/dates";
import { text } from "@/lib/params";
import { getGamesOn, getLastPlayedDate, getNearbyDates, today } from "@/lib/queries";

export const metadata: Metadata = { title: "Games" };

export default async function Games({ searchParams }: PageProps<"/games">) {
  const asked = text((await searchParams).date);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked));
  const date = valid ? asked : ((await getLastPlayedDate()) ?? today());
  const [games, near] = await Promise.all([getGamesOn(date), getNearbyDates(date)]);
  return (
    <>
      <div className="head">
        <div><h1>Games</h1><p>{longDate(date)}</p></div>
        <div className="controls">
          {near.prev && <Link className="btn icon" href={`/games?date=${near.prev}`} aria-label="Previous day with games">←</Link>}
          <DatePicker date={date} />
          {near.next && <Link className="btn icon" href={`/games?date=${near.next}`} aria-label="Next day with games">→</Link>}
        </div>
      </div>
      {games.length ? <GameList games={games} /> : <p className="empty">No games on this date.</p>}
    </>
  );
}
