import { expect, test } from "vitest";
import { homeEdge, matchup, normal, rate, type Result } from "../lib/matchup";

const game = (date: string, home_id: number, away_id: number, home_score: number, away_score: number): Result => ({ date, home_id, away_id, home_score, away_score });

test("the normal curve is symmetric and right at known points", () => {
  expect(normal(0)).toBeCloseTo(0.5, 6);
  expect(normal(1)).toBeCloseTo(0.8413, 4);
  expect(normal(-1.96)).toBeCloseTo(0.025, 3);
});

test("equal teams on a neutral court are a coin flip, and home court helps", () => {
  expect(matchup(2, 2, { venue: 0, home: 2 }).chance).toBeCloseTo(0.5, 6);
  expect(matchup(2, 2, { venue: 1, home: 2 }).chance).toBeGreaterThan(0.5);
  expect(matchup(2, 2, { venue: -1, home: 2 }).chance).toBeLessThan(0.5);
});

test("the two sides' chances add up to one", () => {
  const ab = matchup(5, -1, { venue: 1, home: 2, aTired: true }).chance;
  const ba = matchup(-1, 5, { venue: -1, home: 2, bTired: true }).chance;
  expect(ab + ba).toBeCloseTo(1, 6);
});

test("ratings credit a strong schedule and average to zero", () => {
  // 1 and 2 both beat 3 by 10; 2 also beat 1 by 10, so 2 is best and 1 is above 3.
  const games = [game("2026-11-01", 1, 3, 110, 100), game("2026-11-02", 2, 3, 110, 100), game("2026-11-03", 2, 1, 110, 100)];
  const r = rate(games, "2026-11-04", 0, new Map(), { halfLife: 1e9, priorGames: 0, carryover: 0, cap: 100, sd: 12, backToBack: 0 });
  const [one, two, three] = [1, 2, 3].map((id) => r.get(id)!.rating);
  expect(two).toBeGreaterThan(one);
  expect(one).toBeGreaterThan(three);
  expect(one + two + three).toBeCloseTo(0, 6);
});

test("with no games, a team keeps its share of last season's rating", () => {
  const r = rate([], "2026-10-20", 0, new Map([[1, 5], [2, -5]]));
  expect(r.get(1)!.rating).toBeGreaterThan(0);
  expect(r.get(1)!.weight).toBe(0);
});

test("home edge is the average home margin", () => {
  expect(homeEdge([game("2026-11-01", 1, 2, 100, 96), game("2026-11-02", 2, 1, 100, 100)])).toBe(2);
});
