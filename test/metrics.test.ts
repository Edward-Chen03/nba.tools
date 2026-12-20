import { expect, test } from "vitest";
import { METRICS, combine, gameScore, show, type SeasonTotals } from "../lib/metrics";

// Nikola Jokic, 2024-25. Player totals from the official record; team totals are round numbers.
const jokic: SeasonTotals = {
  gp: 70, gs: 70, min: 2571, pts: 2071, fgm: 786, fga: 1364, tpm: 138, tpa: 331, ftm: 361, fta: 451,
  orb: 200, drb: 692, reb: 892, ast: 716, stl: 126, blk: 45, tov: 230, pf: 161, pm: 595,
  t_min: 16900, t_fgm: 3100, t_fga: 6200, t_fta: 1500, t_orb: 800, t_drb: 2400, t_tov: 950, o_orb: 750, o_drb: 2300,
};

test("per-game and shooting numbers match the published ones", () => {
  expect(show(jokic, "pts")).toBe("29.6");
  expect(show(jokic, "reb")).toBe("12.7");
  expect(show(jokic, "ast")).toBe("10.2");
  expect(show(jokic, "fgp")).toBe("57.6");
  expect(show(jokic, "tpp")).toBe("41.7");
  expect(show(jokic, "efg")).toBe("62.7");
  expect(show(jokic, "ts")).toBe("66.3");
});

test("an average fifth of the team gives 20% usage", () => {
  const even = { ...jokic, min: jokic.t_min / 5, fga: jokic.t_fga / 5, fta: jokic.t_fta / 5, tov: jokic.t_tov / 5 };
  expect(METRICS.usg.value(even)).toBeCloseTo(20);
});

test("missing attempts and plus-minus show a dash, not zero or NaN", () => {
  const none = { ...jokic, tpa: 0, tpm: 0, pm: null };
  expect(show(none, "tpp")).toBe("–");
  expect(show(none, "pm")).toBe("–");
});

test("career lines are weighted by totals", () => {
  const two = combine([{ ...jokic, gp: 10, pts: 100 }, { ...jokic, gp: 30, pts: 900 }]);
  expect(show(two, "pts")).toBe("25.0");
});

test("game score follows Hollinger's formula", () => {
  // 81 points: 28-46 FG, 18-20 FT, 2 ORB, 4 DRB, 2 AST, 3 STL, 1 BLK, 3 TOV, 1 PF
  expect(gameScore({ pts: 81, fgm: 28, fga: 46, ftm: 18, fta: 20, orb: 2, drb: 4, ast: 2, stl: 3, blk: 1, tov: 3, pf: 1 })).toBeCloseTo(63.5);
});
