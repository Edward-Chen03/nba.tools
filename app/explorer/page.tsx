import type { Metadata } from "next";
import { Explorer } from "@/components/explorer";
import { ParamSelect } from "@/components/params";
import { TYPE_OPTIONS, seasonParams, text, typeParam } from "@/lib/params";
import { getLeague } from "@/lib/queries";

export const metadata: Metadata = { title: "Explorer" };

export default async function ExplorerPage({ searchParams }: PageProps<"/explorer">) {
  const params = await searchParams;
  const { season, type, seasonOptions } = await seasonParams(params);
  const rows = await getLeague(season, type);
  return (
    <>
      <div className="head">
        <div><h1>Explorer</h1><p>Plot any statistic against any other for every player in a season. Add per-game stats together to build your own measure.</p></div>
        <div className="controls">
          <ParamSelect label="Season" param="season" value={season} options={seasonOptions} />
          <ParamSelect label="Games" param="type" value={typeParam(type)} options={TYPE_OPTIONS} />
        </div>
      </div>
      {rows.length
        ? <Explorer key={`${season}-${type}`} rows={rows} initial={{ x: text(params.x), y: text(params.y), gp: text(params.gp), min: text(params.min), position: text(params.position) }} />
        : <p className="empty">The playoffs for this season have not started.</p>}
    </>
  );
}
