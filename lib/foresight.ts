/**
 * Foresight: the chance a player clears a line in one game, given that they play. The line can be on
 * one stat or on several added together.
 *
 * Projection = expected minutes x per-minute rate x opponent x venue x rest. Recent games count for more
 * (exponential decay). The spread around the projection is a negative binomial, which suits counts
 * whose variance exceeds their mean. Constants are tuned by scripts/backtest.ts.
 */
export const STAT_KEYS = ["pts", "reb", "ast", "tpm", "stl", "blk"] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export const STAT_NAMES: Record<StatKey, string> = {
  pts: "Points", reb: "Rebounds", ast: "Assists", tpm: "3-pointers", stl: "Steals", blk: "Blocks",
};

export interface StatLine { min: number; pts: number; reb: number; ast: number; tpm: number; stl: number; blk: number }

/** The chosen stats added together. */
export const statValue = (g: Omit<StatLine, "min">, keys: readonly StatKey[]) => keys.reduce((a, k) => a + g[k], 0);
export const statName = (keys: readonly StatKey[]) => keys.map((k) => STAT_NAMES[k]).join(" + ");

/** Reads "pts,reb" from the URL into a clean list in a fixed order. */
export function parseStats(text: string): StatKey[] {
  const asked = new Set(text.split(","));
  return STAT_KEYS.filter((k) => asked.has(k));
}

export interface Params {
  /** Half-lives, in games. Minutes change faster than skill does. */
  minutesHalfLife: number;
  rateHalfLife: number;
  /** Share of expected minutes taken from the longer run, so a few short nights do not count for too much. */
  steadyMinutes: number;
  /** Overdispersion: variance = mean + alpha * mean^2. */
  alpha: Record<StatKey, number>;
  /** How pairs of stats move together: covariance = shared * mean * mean. Keyed "pts+reb", in STAT_KEYS order. */
  shared: Record<string, number>;
}

export const PARAMS: Params = {
  minutesHalfLife: 1.5,
  rateHalfLife: 15,
  steadyMinutes: 0.35,
  alpha: { pts: 0.22, reb: 0.08, ast: 0.05, tpm: 0.1, stl: 0.12, blk: 0.22 },
  shared: {
    "pts+reb": 0.081, "pts+ast": 0.051, "pts+tpm": 0.273, "pts+stl": 0.098, "pts+blk": 0.064,
    "reb+ast": 0.071, "reb+tpm": 0.067, "reb+stl": 0.057, "reb+blk": 0.1,
    "ast+tpm": 0.057, "ast+stl": 0.089, "ast+blk": 0.04,
    "tpm+stl": 0.102, "tpm+blk": 0.059, "stl+blk": 0.084,
  },
};

const HOME_EDGE = 1.01;
const BACK_TO_BACK = 0.985;
/** Games of league-average defence mixed into each opponent's record. */
const OPPONENT_PRIOR = 20;

export interface Context {
  home: boolean;
  backToBack: boolean;
  opponentFactor: number;
}

/** How much of a stat a team allows relative to the league, pulled toward average early in a season. */
export function opponentFactor(allowed: number, games: number, leaguePerGame: number): number {
  if (!leaguePerGame) return 1;
  return (allowed + OPPONENT_PRIOR * leaguePerGame) / ((games + OPPONENT_PRIOR) * leaguePerGame);
}

export interface Projection {
  mean: number; minutes: number; perMinute: number;
  /** Overdispersion of the total. */
  alpha: number;
}

/** Spread of a sum, from the spread of each part and how the parts move together. */
function combinedAlpha(means: number[], keys: readonly StatKey[], params: Params): number {
  const total = means.reduce((a, m) => a + m, 0);
  if (keys.length === 1 || !total) return params.alpha[keys[0]];
  let extra = 0;
  keys.forEach((k, i) => {
    extra += params.alpha[k] * means[i] ** 2;
    for (let j = i + 1; j < keys.length; j++) extra += 2 * (params.shared[`${k}+${keys[j]}`] ?? 0) * means[i] * means[j];
  });
  return Math.max(0.01, extra / total ** 2);
}

/** `history` is oldest first; `keys` are in STAT_KEYS order. */
export function project(history: StatLine[], keys: readonly StatKey[], ctx: Context, params: Params = PARAMS): Projection {
  let minutes = 0, minutesWeight = 0, played = 0, rateWeight = 0;
  const made = keys.map(() => 0);
  const minutesDecay = 0.5 ** (1 / params.minutesHalfLife);
  const rateDecay = 0.5 ** (1 / params.rateHalfLife);
  let wm = 1, wr = 1;
  for (let i = history.length - 1; i >= 0; i--) {
    const g = history[i];
    minutes += wm * g.min;
    minutesWeight += wm;
    for (let k = 0; k < keys.length; k++) made[k] += wr * g[keys[k]];
    played += wr * g.min;
    rateWeight += wr;
    wm *= minutesDecay;
    wr *= rateDecay;
  }
  const steady = params.steadyMinutes;
  const expected = minutesWeight ? (1 - steady) * (minutes / minutesWeight) + steady * (played / rateWeight) : 0;
  const perMinute = played ? made.reduce((a, m) => a + m, 0) / played : 0;
  const adjust = ctx.opponentFactor * (ctx.home ? HOME_EDGE : 1 / HOME_EDGE) * (ctx.backToBack ? BACK_TO_BACK : 1);
  return { mean: expected * perMinute * adjust, minutes: expected, perMinute, alpha: combinedAlpha(made, keys, params) };
}

/** P(X = 0), P(X = 1), ... for a negative binomial with the given mean, up to `max`. */
export function distribution(mean: number, alpha: number, max: number): number[] {
  if (mean <= 0) return [1, ...new Array<number>(max).fill(0)];
  const r = 1 / alpha;
  const q = mean / (mean + r);
  const out = [(1 - q) ** r];
  for (let k = 1; k <= max; k++) out.push((out[k - 1] * q * (k - 1 + r)) / k);
  return out;
}

/** P(X >= line), for whole-number lines. */
export function atLeast(mean: number, alpha: number, line: number): number {
  if (line <= 0) return 1;
  const below = distribution(mean, alpha, line - 1).reduce((a, b) => a + b, 0);
  return Math.min(1, Math.max(0, 1 - below));
}
