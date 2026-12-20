/** Every statistic the site can show, computed from season totals. Used on the server and in the browser. */

export interface SeasonTotals {
  gp: number; gs: number; min: number; pts: number; fgm: number; fga: number; tpm: number; tpa: number;
  ftm: number; fta: number; orb: number; drb: number; reb: number; ast: number; stl: number; blk: number;
  tov: number; pf: number; pm: number | null;
  t_min: number; t_fgm: number; t_fga: number; t_fta: number; t_orb: number; t_drb: number; t_tov: number;
  o_orb: number; o_drb: number;
}

export interface PlayerSeason extends SeasonTotals {
  season: number; type: number; player_id: number; team_id: number; teams: string;
}

/** A season line with the player's details, for leaderboards. */
export interface LeagueRow extends PlayerSeason { name: string; position: string | null; headshot: string | null }

export interface Metric {
  label: string;
  name: string;
  /** Decimal places. */
  digits: number;
  value: (r: SeasonTotals) => number | null;
  /** Lower is better (turnovers, fouls). */
  lower?: boolean;
  /** Per-game counts can be added together in the Explorer. */
  addable?: boolean;
}

const ratio = (a: number, b: number, scale = 100) => (b > 0 ? (scale * a) / b : null);
/** Share of the team's minutes the player was on court for, in units of "one player slot". */
const slot = (r: SeasonTotals) => r.t_min / 5;
const plays = (fga: number, fta: number, tov: number) => fga + 0.44 * fta + tov;
/** Estimated possessions while the player was on court. */
export const possessions = (r: SeasonTotals) =>
  r.t_min > 0 ? ((plays(r.t_fga, r.t_fta, r.t_tov) - r.t_orb) * r.min) / slot(r) : 0;

const COUNTS = {
  pts: ["PTS", "Points"], reb: ["REB", "Rebounds"], ast: ["AST", "Assists"], stl: ["STL", "Steals"], blk: ["BLK", "Blocks"],
  tov: ["TOV", "Turnovers"], orb: ["ORB", "Offensive rebounds"], drb: ["DRB", "Defensive rebounds"],
  fgm: ["FG", "Field goals made"], fga: ["FGA", "Field goals attempted"], tpm: ["3P", "3-pointers made"], tpa: ["3PA", "3-pointers attempted"],
  ftm: ["FT", "Free throws made"], fta: ["FTA", "Free throws attempted"], pf: ["PF", "Fouls"],
} as const;
export type CountKey = keyof typeof COUNTS;

const perGame = Object.fromEntries(
  Object.entries(COUNTS).map(([k, [label, name]]): [string, Metric] => [
    k, { label, name: `${name} per game`, digits: 1, value: (r) => ratio(r[k as CountKey], r.gp, 1), lower: k === "tov" || k === "pf", addable: true },
  ]),
) as Record<CountKey, Metric>;

const per100 = Object.fromEntries(
  Object.entries(COUNTS).map(([k, [label, name]]): [string, Metric] => [
    `${k}_100`, { label, name: `${name} per 100 possessions`, digits: 1, value: (r) => ratio(r[k as CountKey], possessions(r)), lower: k === "tov" || k === "pf" },
  ]),
) as Record<`${CountKey}_100`, Metric>;

const total = Object.fromEntries(
  Object.entries(COUNTS).map(([k, [label, name]]): [string, Metric] => [
    `${k}_tot`, { label, name: `${name}, total`, digits: 0, value: (r) => r[k as CountKey], lower: k === "tov" || k === "pf" },
  ]),
) as Record<`${CountKey}_tot`, Metric>;

const rest = {
  gp: { label: "GP", name: "Games played", digits: 0, value: (r) => r.gp },
  gs: { label: "GS", name: "Games started", digits: 0, value: (r) => r.gs },
  min: { label: "MIN", name: "Minutes per game", digits: 1, value: (r) => ratio(r.min, r.gp, 1) },
  min_tot: { label: "MIN", name: "Minutes, total", digits: 0, value: (r) => r.min },
  pm: { label: "+/-", name: "Plus-minus per game", digits: 1, value: (r) => (r.pm == null ? null : ratio(r.pm, r.gp, 1)) },
  fgp: { label: "FG%", name: "Field goal %", digits: 1, value: (r) => ratio(r.fgm, r.fga) },
  tpp: { label: "3P%", name: "3-point %", digits: 1, value: (r) => ratio(r.tpm, r.tpa) },
  twp: { label: "2P%", name: "2-point %", digits: 1, value: (r) => ratio(r.fgm - r.tpm, r.fga - r.tpa) },
  ftp: { label: "FT%", name: "Free throw %", digits: 1, value: (r) => ratio(r.ftm, r.fta) },
  efg: { label: "eFG%", name: "Effective field goal %", digits: 1, value: (r) => ratio(r.fgm + 0.5 * r.tpm, r.fga) },
  ts: { label: "TS%", name: "True shooting %", digits: 1, value: (r) => ratio(r.pts, 2 * (r.fga + 0.44 * r.fta)) },
  tpr: { label: "3PA rate", name: "Share of shots from three, %", digits: 1, value: (r) => ratio(r.tpa, r.fga) },
  ftr: { label: "FT rate", name: "Free throws per 100 shots", digits: 1, value: (r) => ratio(r.fta, r.fga) },
  usg: { label: "USG%", name: "Usage rate", digits: 1, value: (r) => ratio(plays(r.fga, r.fta, r.tov) * slot(r), r.min * plays(r.t_fga, r.t_fta, r.t_tov)) },
  astp: { label: "AST%", name: "Assist rate", digits: 1, value: (r) => (r.min && r.t_min ? ratio(r.ast, (r.min / slot(r)) * r.t_fgm - r.fgm) : null) },
  orbp: { label: "ORB%", name: "Offensive rebound rate", digits: 1, value: (r) => ratio(r.orb * slot(r), r.min * (r.t_orb + r.o_drb)) },
  drbp: { label: "DRB%", name: "Defensive rebound rate", digits: 1, value: (r) => ratio(r.drb * slot(r), r.min * (r.t_drb + r.o_orb)) },
  trbp: { label: "TRB%", name: "Total rebound rate", digits: 1, value: (r) => ratio(r.reb * slot(r), r.min * (r.t_orb + r.t_drb + r.o_orb + r.o_drb)) },
  tovp: { label: "TOV%", name: "Turnover rate", digits: 1, lower: true, value: (r) => ratio(r.tov, plays(r.fga, r.fta, r.tov)) },
  gmsc: {
    label: "GmSc", name: "Game Score per game", digits: 1,
    value: (r) => ratio(gameScore(r), r.gp, 1),
  },
  pra: { label: "P+R+A", name: "Points + rebounds + assists per game", digits: 1, value: (r) => ratio(r.pts + r.reb + r.ast, r.gp, 1) },
} satisfies Record<string, Metric>;

export type MetricKey = CountKey | `${CountKey}_100` | `${CountKey}_tot` | keyof typeof rest;
export const METRICS: Record<MetricKey, Metric> = { ...perGame, ...per100, ...total, ...rest };
export const isMetric = (k: string): k is MetricKey => Object.hasOwn(METRICS, k);

const counts = Object.keys(COUNTS) as CountKey[];
const shown: CountKey[] = ["fgm", "fga", "tpm", "tpa", "ftm", "fta", "orb", "drb", "reb", "ast", "stl", "blk", "tov", "pf", "pts"];

/** Groups used by the profile and comparison tables. */
export const GROUPS: { key: string; label: string; metrics: MetricKey[] }[] = [
  { key: "per_game", label: "Per game", metrics: ["gp", "gs", "min", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fgp", "tpm", "tpa", "tpp", "ftm", "fta", "ftp", "orb", "drb", "pf", "pm"] },
  { key: "advanced", label: "Advanced", metrics: ["gp", "min", "ts", "efg", "usg", "astp", "orbp", "drbp", "trbp", "tovp", "tpr", "ftr", "gmsc", "pm"] },
  { key: "per_100", label: "Per 100 poss", metrics: ["gp", "min", ...shown.map((k) => `${k}_100` as MetricKey)] },
  { key: "shooting", label: "Shooting", metrics: ["gp", "fgm", "fga", "fgp", "twp", "tpm", "tpa", "tpp", "ftm", "fta", "ftp", "efg", "ts", "tpr", "ftr"] },
  { key: "totals", label: "Totals", metrics: ["gp", "gs", "min_tot", ...shown.map((k) => `${k}_tot` as MetricKey)] },
];

/** Options offered on the Explorer's axes. */
export const AXIS_GROUPS: { label: string; metrics: MetricKey[] }[] = [
  { label: "Per game", metrics: ["min", "pra", ...counts, "pm", "gmsc"] },
  { label: "Shooting", metrics: ["fgp", "twp", "tpp", "ftp", "efg", "ts", "tpr", "ftr"] },
  { label: "Advanced", metrics: ["usg", "astp", "orbp", "drbp", "trbp", "tovp"] },
  { label: "Per 100 possessions", metrics: counts.map((k) => `${k}_100` as MetricKey) },
  { label: "Season", metrics: ["gp", "gs", "min_tot"] },
];

export function gameScore(g: Pick<SeasonTotals, "pts" | "fgm" | "fga" | "fta" | "ftm" | "orb" | "drb" | "stl" | "ast" | "blk" | "pf" | "tov">): number {
  return g.pts + 0.4 * g.fgm - 0.7 * g.fga - 0.4 * (g.fta - g.ftm) + 0.7 * g.orb + 0.3 * g.drb + g.stl + 0.7 * g.ast + 0.7 * g.blk - 0.4 * g.pf - g.tov;
}

export function format(value: number | null, digits: number): string {
  if (value == null || !Number.isFinite(value)) return "–";
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const show = (r: SeasonTotals, key: MetricKey) => format(METRICS[key].value(r), METRICS[key].digits);

/** Adds season lines together, for career rows. */
export function combine(rows: SeasonTotals[]): SeasonTotals {
  const out = { ...rows[0] };
  for (const r of rows.slice(1)) {
    for (const k of Object.keys(rows[0]) as (keyof SeasonTotals)[]) {
      if (typeof out[k] === "number" || typeof r[k] === "number") out[k] = (out[k] ?? 0) + (r[k] ?? 0);
    }
  }
  return out;
}
