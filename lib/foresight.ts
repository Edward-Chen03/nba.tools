/**
 * Foresight: the chance a player clears a line in one game, given that they play. The line can be on
 * one stat or on several added together.
 *
 * Projection = expected minutes x per-minute rate x opponent x venue x rest. Recent games count for more
 * (exponential decay). The spread around the projection is a negative binomial, which suits counts
 * whose variance exceeds their mean. Constants are tuned by scripts/backtest.ts.
 */
export const STAT_KEYS = ["pts", "reb", "ast", "tpm", "stl", "blk", "tov", "fgm", "fga", "tpa", "ftm", "fta", "orb", "drb", "pf"] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export const STAT_NAMES: Record<StatKey, string> = {
  pts: "Points", reb: "Rebounds", ast: "Assists", tpm: "3-pointers", stl: "Steals", blk: "Blocks", tov: "Turnovers",
  fgm: "Field goals", fga: "Field goal attempts", tpa: "3-point attempts", ftm: "Free throws", fta: "Free throw attempts",
  orb: "Offensive rebounds", drb: "Defensive rebounds", pf: "Fouls",
};

export type StatLine = Record<StatKey | "min", number>;

/** The chosen stats added together. */
export const statValue = (g: Omit<StatLine, "min">, keys: readonly StatKey[]) => keys.reduce((a, k) => a + g[k], 0);
export const statName = (keys: readonly StatKey[]) => keys.map((k) => STAT_NAMES[k]).join(" + ");

/** Reads "pts,reb" from the URL, dropping anything unknown or repeated. */
export const parseStats = (text: string): StatKey[] =>
  [...new Set(text.split(","))].filter((k): k is StatKey => (STAT_KEYS as readonly string[]).includes(k));

/** Reaching 10 in several of these in one game. */
export const DOUBLE_STATS = ["pts", "reb", "ast", "stl", "blk"] as const satisfies readonly StatKey[];
export const MILESTONES = { dd: { name: "Double-double", need: 2 }, td: { name: "Triple-double", need: 3 }, qd: { name: "Quadruple-double", need: 4 } } as const;
export type Milestone = keyof typeof MILESTONES;
export const isMilestone = (text: string): text is Milestone => Object.hasOwn(MILESTONES, text);
/** How many of the five are in double figures. */
export const doubleFigures = (g: Omit<StatLine, "min">) => DOUBLE_STATS.filter((k) => g[k] >= 10).length;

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
  alpha: {
    pts: 0.22, reb: 0.08, ast: 0.05, tpm: 0.1, stl: 0.12, blk: 0.22, tov: 0.03,
    fgm: 0.05, fga: 0.05, tpa: 0.02, ftm: 0.5, fta: 0.5, orb: 0.15, drb: 0.08, pf: 0.02,
  },
  shared: {
    "pts+reb": 0.081, "pts+ast": 0.051, "pts+tpm": 0.273, "pts+stl": 0.098, "pts+blk": 0.064, "pts+tov": 0.033, "pts+fgm": 0.212,
    "pts+fga": 0.128, "pts+tpa": 0.135, "pts+ftm": 0.177, "pts+fta": 0.166, "pts+orb": 0.109, "pts+drb": 0.073, "pts+pf": 0.046,
    "reb+ast": 0.071, "reb+tpm": 0.067, "reb+stl": 0.057, "reb+blk": 0.1, "reb+tov": 0.059, "reb+fgm": 0.081, "reb+fga": 0.079,
    "reb+tpa": 0.064, "reb+ftm": 0.088, "reb+fta": 0.089, "reb+orb": 0.273, "reb+drb": 0.256, "reb+pf": 0.04,
    "ast+tpm": 0.057, "ast+stl": 0.089, "ast+blk": 0.04, "ast+tov": 0.043, "ast+fgm": 0.051, "ast+fga": 0.045, "ast+tpa": 0.047,
    "ast+ftm": 0.051, "ast+fta": 0.049, "ast+orb": 0.06, "ast+drb": 0.074, "ast+pf": 0.035,
    "tpm+stl": 0.102, "tpm+blk": 0.059, "tpm+tov": 0.039, "tpm+fgm": 0.254, "tpm+fga": 0.142, "tpm+tpa": 0.271, "tpm+ftm": 0.056,
    "tpm+fta": 0.057, "tpm+orb": 0.061, "tpm+drb": 0.069, "tpm+pf": 0.051,
    "stl+blk": 0.084, "stl+tov": 0.077, "stl+fgm": 0.1, "stl+fga": 0.082, "stl+tpa": 0.077, "stl+ftm": 0.091, "stl+fta": 0.094,
    "stl+orb": 0.077, "stl+drb": 0.051, "stl+pf": 0.046,
    "blk+tov": 0.032, "blk+fgm": 0.064, "blk+fga": 0.066, "blk+tpa": 0.059, "blk+ftm": 0.067, "blk+fta": 0.065, "blk+orb": 0.083,
    "blk+drb": 0.106, "blk+pf": 0.053,
    "tov+fgm": 0.035, "tov+fga": 0.03, "tov+tpa": 0.034, "tov+ftm": 0.026, "tov+fta": 0.029, "tov+orb": 0.061, "tov+drb": 0.059,
    "tov+pf": 0.071,
    "fgm+fga": 0.141, "fgm+tpa": 0.128, "fgm+ftm": 0.074, "fgm+fta": 0.077, "fgm+orb": 0.115, "fgm+drb": 0.072, "fgm+pf": 0.043,
    "fga+tpa": 0.129, "fga+ftm": 0.063, "fga+fta": 0.064, "fga+orb": 0.131, "fga+drb": 0.064, "fga+pf": 0.038,
    "tpa+ftm": 0.053, "tpa+fta": 0.052, "tpa+orb": 0.076, "tpa+drb": 0.061, "tpa+pf": 0.041,
    "ftm+fta": 0.564, "ftm+orb": 0.109, "ftm+drb": 0.082, "ftm+pf": 0.054,
    "fta+orb": 0.116, "fta+drb": 0.08, "fta+pf": 0.055,
    "orb+drb": 0.078, "orb+pf": 0.036,
    "drb+pf": 0.042,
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
    for (let j = i + 1; j < keys.length; j++) extra += 2 * (params.shared[`${k}+${keys[j]}`] ?? params.shared[`${keys[j]}+${k}`] ?? 0) * means[i] * means[j];
  });
  return Math.max(0.01, extra / total ** 2);
}

/** `history` is oldest first. */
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

/** How much a good or bad night lifts every stat at once. About the average of the points, rebounds and assists pairs. */
const NIGHT = 0.07;

/**
 * Chance of exactly 0, 1, ... 5 stats in double figures. Stats are independent once the kind of night
 * (a shared lognormal factor) is known, so this averages over nights.
 */
export function doublesDistribution(parts: Pick<Projection, "mean" | "alpha">[]): number[] {
  const sd = Math.sqrt(Math.log(1 + NIGHT));
  const out = new Array<number>(parts.length + 1).fill(0);
  let weight = 0;
  for (let z = -3; z <= 3; z += 0.5) {
    const w = Math.exp(-z * z / 2), night = Math.exp(sd * z - sd * sd / 2);
    let count = [1];
    for (const { mean, alpha } of parts) {
      const p = atLeast(mean * night, Math.max(0.005, (alpha - NIGHT) / (1 + NIGHT)), 10);
      count = Array.from({ length: count.length + 1 }, (_, n) => (count[n] ?? 0) * (1 - p) + (count[n - 1] ?? 0) * p);
    }
    count.forEach((p, n) => { out[n] += w * p; });
    weight += w;
  }
  return out.map((p) => p / weight);
}
