import type { NextRequest } from "next/server";
import { integer } from "@/lib/params";
import { suggestPlayers } from "@/lib/queries";

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 60);
  const offset = Math.max(0, integer(request.nextUrl.searchParams.get("offset") ?? undefined, 0));
  const players = await suggestPlayers(q, request.nextUrl.searchParams.has("active"), offset);
  return Response.json(players, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" } });
}
