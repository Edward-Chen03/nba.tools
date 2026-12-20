/**
 * Scores the Foresight model on past games, using only what was known before each tip-off.
 *   npm run backtest            score the current constants on the last two seasons
 *   npm run backtest -- --tune  also search for better constants on the three seasons before that
 * Combinations of stats are scored on a sample of the same games. Lines are set at 70%, 100% and 130% of the player's average so far, for players with 10+ games.
 */
import { query } from "../lib/db";
import {
  PARAMS, STAT_KEYS, atLeast, opponentFactor, project, statValue,
  type Params, type StatKey, type StatLine,
} from "../lib/foresight";
import { easternDate, seasonForDate } from "../lib/season";

interface Row extends StatLine { player_id: number; game_id: number; season: number; date: string; home: number; opp_id: number; team_id: number }
interface Case { history: Row[]; game: Row; backToBack: boolean; opp: (keys: readonly StatKey[]) => number }

const HISTORY = 100;

function buildCases(rows: Row[], seasons: Set<number>, every: number): Case[] {
  const cases: Case[] = [];
  const history = new Map<number, Row[]>();
  let allowed = new Map<number, { games: number; totals: Record<string, number> }>();
  let league = { games: 0, totals: {} as Record<string, number> };
  let season = 0, n = 0;
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j < rows.length && rows[j].date === rows[i].date) j++;
    const today = rows.slice(i, j);
    i = j;
    if (today[0].season !== season) {
      season = today[0].season;
      allowed = new Map();
      league = { games: 0, totals: {} };
    }
    for (const game of today) {
      const past = history.get(game.player_id) ?? [];
      const played = past.reduce((a, g) => a + (g.season === season ? 1 : 0), 0);
      if (seasons.has(season) && played >= 10 && n++ % every === 0) {
        const a = allowed.get(game.opp_id);
        // Copied, because the running totals keep changing.
        const theirs = a && { ...a.totals }, theirGames = a?.games ?? 0, everyone = { ...league.totals }, leagueGames = league.games;
        const sum = (t: Record<string, number>, keys: readonly StatKey[]) => keys.reduce((x, k) => x + t[k], 0);
        const opp = (keys: readonly StatKey[]) => (theirs ? opponentFactor(sum(theirs, keys), theirGames, sum(everyone, keys) / leagueGames) : 1);
        const gap = (Date.parse(game.date) - Date.parse(past[past.length - 1].date)) / 86_400_000;
        cases.push({ history: past.slice(-HISTORY), game, backToBack: gap <= 1, opp });
      }
    }
    // Only now does the day's play become known.
    const teams = new Set<string>();
    for (const g of today) {
      const past = history.get(g.player_id);
      if (past) past.push(g);
      else history.set(g.player_id, [g]);
      const a = allowed.get(g.opp_id) ?? { games: 0, totals: {} };
      allowed.set(g.opp_id, a);
      if (!teams.has(`${g.game_id}/${g.opp_id}`)) {
        teams.add(`${g.game_id}/${g.opp_id}`);
        a.games++;
        league.games++;
      }
      for (const k of STAT_KEYS) {
        const v = g[k];
        a.totals[k] = (a.totals[k] ?? 0) + v;
        league.totals[k] = (league.totals[k] ?? 0) + v;
      }
    }
  }
  return cases;
}

interface Score { n: number; brier: number; log: number }
const newScore = (): Score => ({ n: 0, brier: 0, log: 0 });
function add(s: Score, p: number, hit: boolean) {
  const y = hit ? 1 : 0;
  const c = Math.min(0.995, Math.max(0.005, p));
  s.n++;
  s.brier += (p - y) ** 2;
  s.log -= Math.log(hit ? c : 1 - c);
}

type Keys = readonly StatKey[];
/** Every way to add two or more stats together. */
const COMBOS: StatKey[][] = Array.from({ length: 2 ** STAT_KEYS.length }, (_, n) => STAT_KEYS.filter((_, i) => n & (1 << i))).filter((k) => k.length > 1);
const predict = (c: Case, keys: Keys, params: Params) =>
  project(c.history, keys, { home: !!c.game.home, backToBack: c.backToBack, opponentFactor: c.opp(keys) }, params);

function linesFor(c: Case, key: Keys): number[] {
  const current = c.history.filter((g) => g.season === c.game.season);
  const avg = current.reduce((a, g) => a + statValue(g, key), 0) / current.length;
  return [...new Set([0.7, 1, 1.3].map((f) => Math.max(1, Math.round(avg * f))))];
}

function score(cases: Case[], key: Keys, params: Params) {
  const model = newScore(), season = newScore(), last10 = newScore();
  const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, hits: 0 }));
  for (const c of cases) {
    const { mean, alpha } = predict(c, key, params);
    const current = c.history.filter((g) => g.season === c.game.season);
    for (const line of linesFor(c, key)) {
      const hit = statValue(c.game, key) >= line;
      const p = atLeast(mean, alpha, line);
      const rate = (games: Row[]) => (games.filter((g) => statValue(g, key) >= line).length + 1) / (games.length + 2);
      add(model, p, hit);
      add(season, rate(current), hit);
      add(last10, rate(current.slice(-10)), hit);
      const b = bins[Math.min(9, Math.floor(p * 10))];
      b.n++;
      b.p += p;
      b.hits += hit ? 1 : 0;
    }
  }
  return { model, season, last10, bins };
}

function tune(cases: Case[]): Params {
  let best: Params = PARAMS;
  const loss = (params: Params, keys: readonly StatKey[]) =>
    keys.reduce((a, k) => { const s = score(cases, [k], params).model; return a + s.log / s.n; }, 0);
  const keys: StatKey[] = ["pts", "reb", "ast"];
  let low = Infinity;
  for (const minutesHalfLife of [1, 1.5, 2, 3]) {
    for (const rateHalfLife of [12, 15, 20]) {
      for (const steadyMinutes of [0.2, 0.35, 0.5]) {
        const params = { ...best, minutesHalfLife, rateHalfLife, steadyMinutes };
        const l = loss(params, keys);
        if (l < low) [low, best] = [l, params];
      }
    }
  }
  const alpha = { ...best.alpha };
  for (const k of STAT_KEYS) {
    let lowest = Infinity;
    for (const a of [0.02, 0.05, 0.08, 0.1, 0.12, 0.15, 0.18, 0.22, 0.27, 0.33, 0.4]) {
      const l = loss({ ...best, alpha: { ...alpha, [k]: a } }, [k]);
      if (l < lowest) [lowest, alpha[k]] = [l, a];
    }
  }
  const shared: Record<string, number> = {};
  const means = cases.map((c) => STAT_KEYS.map((k) => predict(c, [k], best).mean));
  STAT_KEYS.forEach((a, i) => STAT_KEYS.slice(i + 1).forEach((b) => {
    const j = STAT_KEYS.indexOf(b);
    let together = 0, scale = 0;
    cases.forEach(({ game }, n) => {
      together += (game[a] - means[n][i]) * (game[b] - means[n][j]);
      scale += means[n][i] * means[n][j];
    });
    shared[`${a}+${b}`] = Math.round((1000 * together) / scale) / 1000;
  }));
  return { ...best, alpha, shared };
}

async function main() {
  const now = seasonForDate(easternDate());
  const rows = await query<Row>(
    `SELECT player_id, game_id, season, date, home, team_id, opp_id, min, pts, reb, ast, tpm, stl, blk
     FROM player_games WHERE season >= ? AND type IN (2, 3, 5) ORDER BY date, game_id`, [now - 5]);
  let params = PARAMS;
  if (process.argv.includes("--tune")) {
    params = tune(buildCases(rows, new Set([now - 4, now - 3, now - 2]), 8));
    console.log("Best constants on the tuning seasons:", JSON.stringify(params));
  }
  const test = buildCases(rows, new Set([now - 1, now]), 1);
  console.log(`\nScored on ${test.length} player-games from ${now - 1} and ${now}. Lower is better.\n`);
  console.log("stat  Brier: model  season rate  last 10   Log loss: model  season rate  last 10");
  const empty = () => Array.from({ length: 10 }, () => ({ n: 0, p: 0, hits: 0 }));
  type Bins = ReturnType<typeof empty>;
  const merge = (into: Bins, from: Bins) => from.forEach((b, i) => { into[i].n += b.n; into[i].p += b.p; into[i].hits += b.hits; });
  const single = empty(), combined = empty();
  for (const k of STAT_KEYS) {
    const { model, season, last10, bins } = score(test, [k], params);
    const f = (s: Score, m: "brier" | "log") => (s[m] / s.n).toFixed(4);
    console.log(`${k.padEnd(4)}         ${f(model, "brier")}       ${f(season, "brier")}   ${f(last10, "brier")}            ${f(model, "log")}       ${f(season, "log")}   ${f(last10, "log")}`);
    merge(single, bins);
  }

  const sample = test.filter((_, i) => i % 6 === 0);
  const results = COMBOS.map((keys) => ({ keys, ...score(sample, keys, params) }));
  const mean = (pick: (r: (typeof results)[number]) => Score, m: "brier" | "log") => (results.reduce((a, r) => a + pick(r)[m] / pick(r).n, 0) / results.length).toFixed(4);
  const wins = results.filter((r) => r.model.log / r.model.n < Math.min(r.season.log / r.season.n, r.last10.log / r.last10.n)
    && r.model.brier / r.model.n < Math.min(r.season.brier / r.season.n, r.last10.brier / r.last10.n));
  console.log(`\n${COMBOS.length} combinations on ${sample.length} player-games; the model beats both baselines on both scores for ${wins.length}.`);
  console.log(`mean         ${mean((r) => r.model, "brier")}       ${mean((r) => r.season, "brier")}   ${mean((r) => r.last10, "brier")}            ${mean((r) => r.model, "log")}       ${mean((r) => r.season, "log")}   ${mean((r) => r.last10, "log")}`);
  const error = (b: Bins) => b.reduce((a, x) => a + Math.abs(x.p - x.hits), 0) / b.reduce((a, x) => a + x.n, 0);
  for (const r of results.map((r) => ({ keys: r.keys, e: error(r.bins) })).sort((a, b) => b.e - a.e).slice(0, 4)) {
    console.log(`  largest average miss: ${r.keys.join("+")} ${(100 * r.e).toFixed(1)} points`);
  }
  results.forEach((r) => merge(combined, r.bins));

  for (const [name, bins] of [["single stats", single], ["combinations", combined]] as const) {
  console.log(`\nCalibration, ${name}: when the model said X, how often did it happen?`);
  for (const b of bins) if (b.n) console.log(`  said ${((100 * b.p) / b.n).toFixed(1).padStart(5)}%   happened ${((100 * b.hits) / b.n).toFixed(1).padStart(5)}%   (${b.n} lines)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
