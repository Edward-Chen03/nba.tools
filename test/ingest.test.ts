import { createClient } from "@libsql/client";
import { expect, test } from "vitest";
import { searchKey } from "../lib/search";
import { easternDate, seasonForDate, seasonLabel } from "../lib/season";
import { parseBoxScore, parseScoreboard } from "../scripts/ingest/espn";
import * as store from "../scripts/ingest/store";
import { addsUp, gameStatus, gameType, type BoxLine, type GameRow } from "../scripts/ingest/types";

const event = (over: object = {}, note?: string) => ({
  id: "1", date: "2026-12-19T00:30Z", season: { year: 2027, type: 2 },
  competitions: [{
    status: { type: { name: "STATUS_FINAL" } }, notes: note ? [{ headline: note }] : [],
    competitors: [{ homeAway: "home", score: "110", team: { id: "2" } }, { homeAway: "away", score: "99", team: { id: "26" } }],
  }], ...over,
});

const line = (over: Partial<BoxLine>): BoxLine => ({
  player_id: 1, game_id: 1, season: 2027, type: 2, date: "2026-12-18", team_id: 2, opp_id: 26, home: 1, starter: 1, min: 240, pts: 110,
  fgm: 40, fga: 85, tpm: 12, tpa: 35, ftm: 18, fta: 22, orb: 10, drb: 34, reb: 44, ast: 25, stl: 8, blk: 5, tov: 12, pf: 20, pm: 11, ...over,
});

test("late games belong to the Eastern date they were played on", () => {
  expect(parseScoreboard({ events: [event()] })[0]).toMatchObject({ date: "2026-12-18", status: "final", home_score: 110, type: 2 });
});

test("All-Star and exhibition teams are ignored", () => {
  const e = event();
  e.competitions[0].competitors[0].team.id = "31";
  expect(parseScoreboard({ events: [e] })).toEqual([]);
});

test("only the Cup final is kept out of season statistics", () => {
  expect(gameType(2, "NBA Cup Championship")).toBe(6);
  expect(gameType(2, "NBA In-Season Tournament Championship")).toBe(6);
  expect(gameType(2, "NBA Cup - Semifinals")).toBe(2);
  expect(gameType(3, "NBA Finals - Game 7")).toBe(3);
  expect(gameStatus("STATUS_POSTPONED")).toBe("postponed");
});

test("box scores are read by column name and skip players who did not play", () => {
  const [game] = parseScoreboard({ events: [event()] });
  const keys = ["points", "minutes", "fieldGoalsMade-fieldGoalsAttempted", "plusMinus"];
  const { lines } = parseBoxScore({ boxscore: { players: [{ team: { id: "26" }, statistics: [{ keys, athletes: [
    { athlete: { id: "7", displayName: "A" }, starter: true, stats: ["12", "30", "5-11", "-4"] },
    { athlete: { id: "8", displayName: "B" }, didNotPlay: true, stats: [] },
    { athlete: { id: "9", displayName: "C" }, stats: ["0", "0", "0-0", "0"] },
  ] }] }] } }, game);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ player_id: 7, pts: 12, min: 30, fgm: 5, fga: 11, pm: -4, home: 0, opp_id: 2 });
});

test("dates map to seasons", () => {
  expect(seasonForDate("2026-10-20")).toBe(2027);
  expect(seasonForDate("2027-06-15")).toBe(2027);
  expect(seasonLabel(2000)).toBe("1999-00");
  expect(easternDate(new Date("2026-12-20T04:59:00Z"))).toBe("2026-12-19");
});

test("names are searchable without accents or punctuation", () => {
  expect(searchKey("Luka Dončić")).toBe("luka doncic");
  expect(searchKey("De'Aaron Fox")).toBe("deaaron fox");
});

test("re-running an update replaces rows instead of double counting", async () => {
  const db = createClient({ url: ":memory:" });
  await store.migrate(db);
  const game: GameRow = { id: 1, season: 2027, type: 2, date: "2026-12-18", start_utc: "2026-12-19T00:30Z", status: "final", home_id: 2, away_id: 26, home_score: 110, away_score: 99, note: null };
  const away = line({ player_id: 2, team_id: 26, opp_id: 2, home: 0, pts: 99, pm: -11 });
  expect(addsUp(game, [line({}), away])).toBe(true);
  expect(addsUp(game, [line({})])).toBe(false);

  await store.saveTeamSeasons(db, 2027, [{ id: 2, abbr: "BOS", name: "Boston Celtics" }, { id: 26, abbr: "UTAH", name: "Utah Jazz" }]);
  await store.savePlayers(db, [{ id: 1, name: "One", position: "G", headshot: null }, { id: 2, name: "Two", position: "C", headshot: null }]);
  for (const ast of [25, 26]) { // the second pass carries a stat correction
    await store.saveGames(db, [game], false);
    await store.replaceBoxScore(db, 1, [line({ ast }), away]);
    await store.rebuildSeason(db, 2027);
  }
  // A stale schedule file must not undo a finished game.
  await store.saveGames(db, [{ ...game, status: "scheduled", home_score: null, away_score: null }], true);

  const season = (await db.execute("SELECT gp, ast, teams, t_fga, o_drb FROM player_seasons WHERE player_id = 1")).rows[0];
  expect({ ...season }).toMatchObject({ gp: 1, ast: 26, teams: "BOS", t_fga: 85, o_drb: 34 });
  expect((await db.execute("SELECT wins, losses FROM team_seasons WHERE team_id = 2")).rows[0]).toMatchObject({ wins: 1, losses: 0 });
  expect((await db.execute("SELECT status FROM games")).rows[0].status).toBe("final");
  expect(await store.suspectGames(db, 2027, 2027)).toEqual([]);
});
