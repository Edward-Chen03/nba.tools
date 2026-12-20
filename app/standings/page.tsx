import type { Metadata } from "next";
import { TeamLogo } from "@/components/face";
import { ParamSelect } from "@/components/params";
import { seasonParams } from "@/lib/params";
import { getStandings, type Standing } from "@/lib/queries";

export const metadata: Metadata = { title: "Standings" };

function Conference({ name, teams }: { name: string; teams: Standing[] }) {
  const lead = teams[0];
  return (
    <section className="section">
      <h2>{name}</h2>
      <div className="table tight">
        <table>
          <thead><tr><th>#</th><th className="l stick">Team</th><th>W</th><th>L</th><th>Win %</th><th>GB</th><th>PF</th><th>PA</th><th>Diff</th></tr></thead>
          <tbody>
            {teams.map((t, i) => {
              const behind = (lead.wins - t.wins + t.losses - lead.losses) / 2;
              const diff = t.pf - t.pa;
              return (
                <tr key={t.team_id}>
                  <td className="muted">{i + 1}</td>
                  <td className="l stick"><span className="who"><TeamLogo src={t.logo} />{t.name}</span></td>
                  <td>{t.wins}</td><td>{t.losses}</td><td>{((100 * t.wins) / (t.wins + t.losses)).toFixed(1)}</td><td>{behind || "–"}</td>
                  <td>{t.pf.toFixed(1)}</td><td>{t.pa.toFixed(1)}</td><td className={diff >= 0 ? "win" : "loss"}>{diff > 0 && "+"}{diff.toFixed(1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function Standings({ searchParams }: PageProps<"/standings">) {
  const { season, seasonOptions } = await seasonParams(await searchParams);
  const teams = await getStandings(season);
  return (
    <>
      <div className="head">
        <div><h1>Standings</h1><p>Teams are grouped by today&apos;s conferences. Ties are not broken by the league&apos;s tiebreak rules.</p></div>
        <ParamSelect label="Season" param="season" value={season} options={seasonOptions} />
      </div>
      <div className="columns">
        {["East", "West"].map((c) => <Conference key={c} name={`${c}ern Conference`} teams={teams.filter((t) => t.conference === c)} />)}
      </div>
    </>
  );
}
