/**
 * Head to head: the chance one team beats another in a single game.
 *
 * Each team gets a rating in points per game against an average team, from its scoring margins adjusted
 * for the opponents it has played (as in the Simple Rating System). Recent games count for more, and early
 * in a season the rating leans on last season's. The expected margin is the gap in ratings plus home court
 * and rest; game margins spread around that expectation roughly normally, which turns it into a chance.
 * Constants are tuned by scripts/backtest-matchups.ts.
 */
export interface Result {
  date: string; home_id: number; away_id: number; home_score: number; away_score: number;
}

export interface MatchupParams {
  /** Days for a game's weight to halve. */
  halfLife: number;
  /** Games of last season's rating mixed into this season's. */
  priorGames: number;
  /** How much of last season's rating carries over (rosters change). */
  carryover: number;
  /** Margins beyond this are cut back, so one blowout does not count for too much. */
  cap: number;
  /** Standard deviation of a game's margin around its expectation, in points. */
  sd: number;
  /** Points lost on the second night of a back-to-back. */
  backToBack: number;
}

export const MATCHUP: MatchupParams = { halfLife: 60, priorGames: 8, carryover: 0.8, cap: 30, sd: 12.5, backToBack: 2 };

export interface Rating {
  team_id: number;
  /** Points per game better than an average team, on a neutral court. */
  rating: number;
  /** Average margin this season, before adjusting for opponents. */
  margin: number;
  /** Average rating of the opponents faced. */
  schedule: number;
  /** Last season's rating, scaled by the carryover. */
  prior: number;
  games: number;
  /** Share of the rating that comes from this season rather than last. */
  weight: number;
}

const DAY = 86_400_000;

/** The average home team's margin. */
export function homeEdge(games: Result[]): number {
  if (!games.length) return 0;
  return games.reduce((a, g) => a + g.home_score - g.away_score, 0) / games.length;
}

/**
 * Ratings as of `asOf`, from this season's `games` (all before that date) and last season's ratings.
 * Solves margin = home + rating - opponent rating, by least squares, by repeated averaging.
 */
export function rate(games: Result[], asOf: string, home: number, prior: Map<number, number> = new Map(), params: MatchupParams = MATCHUP): Map<number, Rating> {
  const now = Date.parse(asOf);
  const decay = Math.log(2) / params.halfLife;
  const ids = new Set<number>([...prior.keys()]);
  for (const g of games) { ids.add(g.home_id); ids.add(g.away_id); }

  // Each team's games from its own side: margin with home court taken out, the opponent and a weight.
  const sides = new Map<number, { margin: number; raw: number; opp: number; w: number }[]>([...ids].map((id) => [id, []]));
  for (const g of games) {
    const raw = g.home_score - g.away_score;
    const margin = Math.max(-params.cap, Math.min(params.cap, raw)) - home;
    const w = Math.exp(-decay * Math.max(0, (now - Date.parse(g.date)) / DAY));
    sides.get(g.home_id)!.push({ margin, raw, opp: g.away_id, w });
    sides.get(g.away_id)!.push({ margin: -margin, raw: -raw, opp: g.home_id, w });
  }

  const start = (id: number) => params.carryover * (prior.get(id) ?? 0);
  let r = new Map([...ids].map((id) => [id, start(id)]));
  for (let pass = 0; pass < 100; pass++) {
    const next = new Map<number, number>();
    for (const id of ids) {
      let sum = params.priorGames * start(id), weight = params.priorGames;
      for (const s of sides.get(id)!) { sum += s.w * (s.margin + r.get(s.opp)!); weight += s.w; }
      next.set(id, weight ? sum / weight : 0);
    }
    // An average team is zero.
    const mean = [...next.values()].reduce((a, v) => a + v, 0) / Math.max(1, next.size);
    let moved = 0;
    for (const [id, v] of next) { next.set(id, v - mean); moved = Math.max(moved, Math.abs(v - mean - r.get(id)!)); }
    r = next;
    if (moved < 1e-6) break;
  }

  return new Map([...ids].map((id) => {
    const own = sides.get(id)!;
    const n = own.length;
    const seen = own.reduce((a, s) => a + s.w, 0);
    return [id, {
      team_id: id, rating: r.get(id)!, prior: start(id), games: n,
      margin: n ? own.reduce((a, s) => a + s.raw, 0) / n : 0,
      schedule: n ? own.reduce((a, s) => a + r.get(s.opp)!, 0) / n : 0,
      weight: seen / (seen + params.priorGames),
    }];
  }));
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26, good to about 1e-7). */
export function normal(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const erf = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z / 2);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

export interface Matchup {
  /** Team A's expected margin, and its parts. */
  margin: number; ratings: number; venue: number; rest: number;
  /** Chance team A wins. */
  chance: number;
}

/**
 * `venue` is 1 when team A is at home, -1 when team B is, 0 on a neutral court.
 * The back-to-back flags are for the second night of one.
 */
export function matchup(a: number, b: number, opts: { venue: -1 | 0 | 1; home: number; aTired?: boolean; bTired?: boolean }, params: MatchupParams = MATCHUP): Matchup {
  const venue = opts.venue * opts.home;
  const rest = ((opts.bTired ? 1 : 0) - (opts.aTired ? 1 : 0)) * params.backToBack;
  const margin = a - b + venue + rest;
  return { margin, ratings: a - b, venue, rest, chance: normal(margin / params.sd) };
}
