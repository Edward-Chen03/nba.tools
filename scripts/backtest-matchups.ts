/**
 * Scores the head-to-head model on past games, using only results from before each game day.
 *   npm run backtest:teams           score the current constants
 *   npm run backtest:teams -- --tune search for better constants on the earlier seasons, then score them on the later ones
 */
import { query } from "../lib/db";
import { MATCHUP, homeEdge, matchup, rate, type MatchupParams, type Result } from "../lib/matchup";

interface Game extends Result { season: number }

let bySeason = new Map<number, Game[]>();

async function load() {
  const games = await query<Game>(
  `SELECT season, date, home_id, away_id, home_score, away_score FROM games
   WHERE status = 'final' AND type IN (2, 3, 5, 6) AND home_score IS NOT NULL ORDER BY date, id`);
  bySeason = new Map();
  for (const g of games) (bySeason.get(g.season) ?? bySeason.set(g.season, []).get(g.season)!).push(g);
}

interface Score { n: number; logLoss: number; brier: number; right: number; buckets: { n: number; p: number; won: number }[]; residual: number; tired: { n: number; sum: number } }

function score(test: number[], params: MatchupParams): Score {
  const s: Score = { n: 0, logLoss: 0, brier: 0, right: 0, buckets: Array.from({ length: 10 }, () => ({ n: 0, p: 0, won: 0 })), residual: 0, tired: { n: 0, sum: 0 } };
  for (const season of test) {
    const last = bySeason.get(season - 1) ?? [];
    const lastEnd = last.at(-1)?.date ?? `${season - 1}-07-01`;
    const prior = new Map([...rate(last, lastEnd, homeEdge(last), new Map(), { ...params, priorGames: 0, halfLife: 1e9 })].map(([id, r]) => [id, r.rating]));
    const these = bySeason.get(season)!;
    const lastPlayed = new Map<number, string>();
    for (let i = 0; i < these.length; ) {
      let j = i;
      while (j < these.length && these[j].date === these[i].date) j++;
      const before = these.slice(0, i);
      const home = homeEdge([...last, ...before]);
      const ratings = rate(before, these[i].date, home, prior, params);
      for (const g of these.slice(i, j)) {
        const prev = (id: number) => lastPlayed.get(id);
        const tired = (id: number) => prev(id) !== undefined && (Date.parse(g.date) - Date.parse(prev(id)!)) / 86_400_000 <= 1;
        const m = matchup(ratings.get(g.home_id)?.rating ?? 0, ratings.get(g.away_id)?.rating ?? 0,
          { venue: 1, home, aTired: tired(g.home_id), bTired: tired(g.away_id) }, params);
        const won = g.home_score > g.away_score ? 1 : 0;
        const p = Math.min(0.999, Math.max(0.001, m.chance));
        s.n++;
        s.logLoss -= won ? Math.log(p) : Math.log(1 - p);
        s.brier += (p - won) ** 2;
        s.right += (p >= 0.5) === !!won ? 1 : 0;
        const actual = g.home_score - g.away_score;
        s.residual += (actual - m.margin) ** 2;
        // How far off the margin is for tired teams, before the rest adjustment.
        const t = (tired(g.away_id) ? 1 : 0) - (tired(g.home_id) ? 1 : 0);
        if (t) { s.tired.n++; s.tired.sum += t * (actual - (m.margin - m.rest)); }
        const b = s.buckets[Math.min(9, Math.floor(p * 10))];
        b.n++; b.p += p; b.won += won;
      }
      for (const g of these.slice(i, j)) { lastPlayed.set(g.home_id, g.date); lastPlayed.set(g.away_id, g.date); }
      i = j;
    }
  }
  return s;
}

const report = (label: string, s: Score) => {
  console.log(`${label}: ${s.n} games, log loss ${(s.logLoss / s.n).toFixed(4)}, Brier ${(s.brier / s.n).toFixed(4)}, picked ${(100 * s.right / s.n).toFixed(1)}%,`
    + ` margin SD ${Math.sqrt(s.residual / s.n).toFixed(2)}, back-to-back costs ${(s.tired.sum / Math.max(1, s.tired.n)).toFixed(2)} pts (${s.tired.n} games)`);
  for (const b of s.buckets) if (b.n) console.log(`  said ${(100 * b.p / b.n).toFixed(0).padStart(3)}%  happened ${(100 * b.won / b.n).toFixed(1).padStart(5)}%  (${b.n})`);
};

async function main() {
  await load();
  const seasons = [...bySeason.keys()].sort();
  const recent = seasons.filter((s) => s >= seasons.at(-1)! - 2 && bySeason.has(s - 1));
  const earlier = seasons.filter((s) => s >= seasons.at(-1)! - 10 && s < recent[0] && bySeason.has(s - 1));

if (process.argv.includes("--tune")) {
    let best = { ...MATCHUP };
    let bestLoss = score(earlier, best).logLoss;
    const grid: Partial<Record<keyof MatchupParams, number[]>> = {
      halfLife: [20, 30, 45, 60, 90, 150, 1e9], priorGames: [4, 8, 12, 18, 25], carryover: [0.5, 0.6, 0.7, 0.8, 0.9, 1],
      cap: [20, 25, 30, 40, 1e9], sd: [11.5, 12, 12.5, 13, 13.5, 14], backToBack: [0, 1, 1.5, 2, 2.5],
    };
    for (let round = 0; round < 2; round++) {
      for (const [key, values] of Object.entries(grid) as [keyof MatchupParams, number[]][]) {
        for (const v of values) {
          const loss = score(earlier, { ...best, [key]: v }).logLoss;
          if (loss < bestLoss) { bestLoss = loss; best = { ...best, [key]: v }; }
        }
        console.log(round, key, best[key]);
      }
    }
    console.log("best", best);
    report(`Tuned, seasons ${earlier[0]}-${earlier.at(-1)}`, score(earlier, best));
    report(`Tuned, seasons ${recent[0]}-${recent.at(-1)} (not used to tune)`, score(recent, best));
  } else {
    report(`Seasons ${recent[0]}-${recent.at(-1)}`, score(recent, MATCHUP));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
