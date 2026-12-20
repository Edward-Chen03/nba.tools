import type { NextRequest } from "next/server";
import { suggestPlayers } from "@/lib/queries";

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 60);
  const players = await suggestPlayers(q, request.nextUrl.searchParams.has("active"));
  return Response.json(players, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" } });
}
