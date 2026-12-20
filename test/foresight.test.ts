import { expect, test } from "vitest";
import { atLeast, distribution, opponentFactor, parseStats, project, type StatLine } from "../lib/foresight";

const game = (min: number, pts: number): StatLine => ({ min, pts, reb: 5, ast: 5, tpm: 2, stl: 1, blk: 0 });
const neutral = { home: true, backToBack: false, opponentFactor: 1 };

test("the distribution is complete and has the requested mean", () => {
  const d = distribution(24, 0.22, 400);
  expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  expect(d.reduce((a, p, k) => a + p * k, 0)).toBeCloseTo(24, 3);
});

test("chances fall as the line rises, and stay between 0 and 1", () => {
  const p = Array.from({ length: 80 }, (_, n) => atLeast(20, 0.22, n));
  expect(p[0]).toBe(1);
  p.slice(1).forEach((v, i) => { expect(v).toBeLessThanOrEqual(p[i]); expect(v).toBeGreaterThanOrEqual(0); });
});

test("a player who never records the stat is not given a chance of it", () => {
  expect(atLeast(0, 0.2, 1)).toBe(0);
});

test("recent games count for more", () => {
  const rising = project([...Array(10).fill(game(20, 10)), ...Array(5).fill(game(36, 27))], ["pts"], neutral);
  const falling = project([...Array(5).fill(game(36, 27)), ...Array(10).fill(game(20, 10))], ["pts"], neutral);
  expect(rising.mean).toBeGreaterThan(20);
  expect(falling.mean).toBeLessThan(15);
});

test("opponent effects start small and grow with evidence", () => {
  expect(opponentFactor(0, 0, 110)).toBe(1);
  expect(opponentFactor(2 * 121, 2, 110)).toBeLessThan(opponentFactor(60 * 121, 60, 110));
});

test("a combination projects to the sum of its parts", () => {
  const history = Array.from({ length: 12 }, (_, i) => game(30 + (i % 4), 18 + i));
  const mean = (keys: Parameters<typeof project>[1]) => project(history, keys, neutral).mean;
  expect(mean(["pts", "reb", "ast"])).toBeCloseTo(mean(["pts"]) + mean(["reb"]) + mean(["ast"]), 6);
});

test("stats in the URL are cleaned up", () => {
  expect(parseStats("ast,pts,nope,pts")).toEqual(["pts", "ast"]);
  expect(parseStats("")).toEqual([]);
});
