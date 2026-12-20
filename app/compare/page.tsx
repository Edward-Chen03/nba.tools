import type { Metadata } from "next";
import { ComparePickers, Comparison } from "@/components/comparison";
import { integer, type SearchParams } from "@/lib/params";
import { getPlayer, getPlayerSeasons } from "@/lib/queries";

export const metadata: Metadata = { title: "Compare players" };

async function side(params: SearchParams, key: "a" | "b") {
  const player = await getPlayer(integer(params[key], 0));
  if (!player) return null;
  const rows = await getPlayerSeasons(player.id);
  return { id: player.id, name: player.name, headshot: player.headshot, rows };
}

export default async function Compare({ searchParams }: PageProps<"/compare">) {
  const params = await searchParams;
  const [a, b] = await Promise.all([side(params, "a"), side(params, "b")]);
  return (
    <>
      <div className="head">
        <div><h1>Compare players</h1><p>Any two players since 1993-94, in any season or over their careers.</p></div>
        <ComparePickers a={a?.name ?? null} b={b?.name ?? null} />
      </div>
      {a && b ? <Comparison key={`${a.id}-${b.id}`} a={a} b={b} />
        : <p className="empty">{a || b ? `Pick someone to compare with ${(a ?? b)!.name}.` : "Pick two players to start."}</p>}
    </>
  );
}
