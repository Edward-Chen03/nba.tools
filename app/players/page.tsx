import type { Metadata } from "next";
import Link from "next/link";
import { Face } from "@/components/face";
import { PlayerFilters } from "@/components/player-filters";
import { integer, text } from "@/lib/params";
import { PAGE_SIZE, findPlayers, getTeams } from "@/lib/queries";
import { seasonLabel } from "@/lib/season";

export const metadata: Metadata = { title: "Players" };

export default async function Players({ searchParams }: PageProps<"/players">) {
  const params = await searchParams;
  const filter = {
    q: text(params.q).slice(0, 60), team: integer(params.team, 0), all: text(params.all) === "1",
    position: ["G", "F", "C"].includes(text(params.position)) ? text(params.position) : "",
    page: Math.max(1, integer(params.page, 1)),
  };
  const [{ players, total }, teams] = await Promise.all([findPlayers(filter), getTeams()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (page: number) => {
    const next = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v ? [[k, text(v)]] : [])));
    next.set("page", String(page));
    return `/players?${next}`;
  };
  return (
    <>
      <div className="head"><h1>Players</h1><span className="muted">{total.toLocaleString("en-US")} {total === 1 ? "player" : "players"}</span></div>
      <PlayerFilters {...filter} teams={teams.map((t) => ({ value: t.id, label: t.name }))} />
      {players.length ? (
        <div className="table">
          <table>
            <thead><tr><th className="l stick">Player</th><th className="l">Team</th><th className="l">Position</th><th>Height</th><th>Weight</th><th className="l">College</th><th>Seasons</th></tr></thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id}>
                  <td className="l stick"><Link className="who" href={`/players/${p.id}`}><Face name={p.name} src={p.headshot} size={36} />{p.name}</Link></td>
                  <td className="l">{p.team_name ?? <span className="muted">–</span>}</td>
                  <td className="l">{p.position ?? "–"}</td>
                  <td>{p.height_in ? `${Math.floor(p.height_in / 12)}′${p.height_in % 12}″` : "–"}</td>
                  <td>{p.weight_lb ? `${p.weight_lb} lb` : "–"}</td>
                  <td className="l">{p.college ?? "–"}</td>
                  <td>{!p.first_season || !p.last_season ? "Yet to play" : p.first_season === p.last_season ? seasonLabel(p.first_season) : `${seasonLabel(p.first_season)} to ${seasonLabel(p.last_season)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">No players match. {filter.all ? "Check the spelling or clear a filter." : "Tick “Include former players” to search everyone since 1993."}</p>
      )}
      {pages > 1 && (
        <nav className="controls" style={{ justifyContent: "center", alignItems: "center" }} aria-label="Pages">
          {filter.page > 1 && <Link className="btn" href={link(filter.page - 1)}>Previous</Link>}
          <span className="muted">Page {filter.page} of {pages}</span>
          {filter.page < pages && <Link className="btn" href={link(filter.page + 1)}>Next</Link>}
        </nav>
      )}
    </>
  );
}
