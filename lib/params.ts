import { getSeasons } from "./queries";
import { PLAYOFFS, REGULAR, seasonLabel } from "./season";

export type SearchParams = Record<string, string | string[] | undefined>;

export const text = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function integer(v: string | string[] | undefined, fallback: number): number {
  const n = Number(text(v));
  return text(v) !== "" && Number.isSafeInteger(n) && n >= 0 ? n : fallback;
}

/** Reads `season` and `type` from the URL, falling back to the current regular season. */
export async function seasonParams(params: SearchParams) {
  const seasons = await getSeasons();
  const asked = integer(params.season, 0);
  return {
    season: seasons.includes(asked) ? asked : seasons[0],
    type: text(params.type) === "playoffs" ? PLAYOFFS : REGULAR,
    seasonOptions: seasons.map((s) => ({ value: s, label: seasonLabel(s) })),
  };
}

export const TYPE_OPTIONS = [{ value: "regular", label: "Regular season" }, { value: "playoffs", label: "Playoffs" }];
export const typeParam = (type: number) => (type === PLAYOFFS ? "playoffs" : "regular");
