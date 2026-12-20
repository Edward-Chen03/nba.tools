import type { Client, InStatement, InValue } from "@libsql/client";
import { SCHEMA } from "../../lib/schema";
import { searchKey } from "../../lib/search";
import type { BulkTeam } from "./bulk";
import type { RosterPlayer, TeamInfo } from "./espn";
import type { BoxLine, GameRow, PlayerStub } from "./types";

const STATS = ["min", "pts", "fgm", "fga", "tpm", "tpa", "ftm", "fta", "orb", "drb", "reb", "ast", "stl", "blk", "tov", "pf"];

export async function migrate(db: Client) {
  await db.batch(SCHEMA, "write");
}

/** Multi-row upsert. Packing many rows per statement keeps round trips to the hosted database low. */
function upserts(table: string, columns: string[], rows: object[], conflict: string): InStatement[] {
  const perStatement = Math.floor(5000 / columns.length);
  const tuple = `(${columns.map(() => "?").join(",")})`;
  const out: InStatement[] = [];
  for (let i = 0; i < rows.length; i += perStatement) {
    const chunk = rows.slice(i, i + perStatement) as Record<string, InValue>[];
    out.push({
      sql: `INSERT INTO ${table} (${columns.join(",")}) VALUES ${chunk.map(() => tuple).join(",")} ON CONFLICT ${conflict}`,
      args: chunk.flatMap((r) => columns.map((c) => r[c] ?? null)),
    });
  }
  return out;
}

async function run(db: Client, statements: InStatement[]) {
  for (let i = 0; i < statements.length; i += 10) await db.batch(statements.slice(i, i + 10), "write");
}

export async function saveTeams(db: Client, teams: TeamInfo[]) {
  await run(db, upserts("teams", ["id", "abbr", "name", "short_name", "color", "logo", "conference"], teams,
    `(id) DO UPDATE SET abbr=excluded.abbr, name=excluded.name, short_name=excluded.short_name,
     color=excluded.color, logo=excluded.logo, conference=excluded.conference`));
}

/** `keepFinal` protects results we already have from a schedule file that may lag behind them. */
export async function saveGames(db: Client, games: GameRow[], keepFinal: boolean) {
  const cols = ["id", "season", "type", "date", "start_utc", "status", "home_id", "away_id", "home_score", "away_score", "note"];
  const set = cols.slice(1).map((c) => `${c}=excluded.${c}`).join(", ");
  // Only touch rows that changed, so nightly schedule refreshes cost almost no writes.
  const changed = `(games.status, games.start_utc, games.type, games.home_score, games.away_score)
    IS NOT (excluded.status, excluded.start_utc, excluded.type, excluded.home_score, excluded.away_score)`;
  await run(db, upserts("games", cols, games,
    `(id) DO UPDATE SET ${set} WHERE ${keepFinal ? "games.status <> 'final' AND " : ""}${changed}`));
}

export async function savePlayers(db: Client, players: PlayerStub[]) {
  const rows = players.map((p) => ({ ...p, search: searchKey(p.name) }));
  await run(db, upserts("players", ["id", "name", "search", "position", "headshot"], rows,
    `(id) DO UPDATE SET name=excluded.name, search=excluded.search,
     position=COALESCE(excluded.position, players.position), headshot=COALESCE(excluded.headshot, players.headshot)
     WHERE (players.name, players.position, players.headshot) IS NOT
       (excluded.name, COALESCE(excluded.position, players.position), COALESCE(excluded.headshot, players.headshot))`));
}

/** Call with all 30 rosters: anyone missing from them is marked inactive. */
export async function saveRosters(db: Client, players: RosterPlayer[]) {
  const cols = ["id", "name", "search", "position", "headshot", "team_id", "jersey", "height_in", "weight_lb", "birth_date", "college", "injury", "active"];
  const rows = players.map((p) => ({ ...p, search: searchKey(p.name), active: 1 }));
  const set = cols.slice(1).map((c) => `${c}=COALESCE(excluded.${c}, players.${c})`).join(", ");
  await db.batch([
    "UPDATE players SET active = 0, injury = NULL, team_id = NULL WHERE active = 1",
    ...upserts("players", cols, rows, `(id) DO UPDATE SET ${set}`),
  ], "write");
}

const LINE_COLS = ["player_id", "game_id", "season", "type", "date", "team_id", "opp_id", "home", "starter", ...STATS, "pm"];

/** Replaces a game's stored lines, so late stat corrections (and removals) are picked up. */
export async function replaceBoxScore(db: Client, gameId: number, lines: BoxLine[]) {
  await db.batch([
    { sql: "DELETE FROM player_games WHERE game_id = ?", args: [gameId] },
    ...upserts("player_games", LINE_COLS, lines, "DO NOTHING"),
  ], "write");
}

/** Bulk load for a season that has no rows yet. */
export async function insertBoxScores(db: Client, lines: BoxLine[]) {
  await run(db, upserts("player_games", LINE_COLS, lines, "DO NOTHING"));
}

export async function clearBoxScores(db: Client, season: number) {
  await db.execute({ sql: "DELETE FROM player_games WHERE game_id IN (SELECT id FROM games WHERE season = ?)", args: [season] });
}

export async function saveTeamSeasons(db: Client, season: number, teams: BulkTeam[]) {
  await run(db, upserts("team_seasons", ["season", "team_id", "abbr", "name"],
    teams.map((t) => ({ season, team_id: t.id, abbr: t.abbr, name: t.name })),
    "(season, team_id) DO UPDATE SET abbr=excluded.abbr, name=excluded.name"));
}

/** Rebuilds everything derived from box scores for one season, atomically. */
export async function rebuildSeason(db: Client, season: number) {
  const sums = STATS.map((s) => `SUM(pg.${s})`).join(", ");
  const record = (home: string, away: string) => `(SELECT COUNT(*) FROM games g
    WHERE g.season = team_seasons.season AND g.type = 2 AND g.status = 'final'
      AND ((g.home_id = team_id AND g.home_score ${home} g.away_score) OR (g.away_id = team_id AND g.home_score ${away} g.away_score)))`;
  await db.batch([
    { sql: "DELETE FROM team_games WHERE season = ?", args: [season] },
    {
      sql: `INSERT INTO team_games (season, type, team_id, game_id, opp_id, ${STATS.join(", ")})
        SELECT pg.season, pg.type, pg.team_id, pg.game_id, pg.opp_id, ${sums}
        FROM games g CROSS JOIN player_games pg ON pg.game_id = g.id
        WHERE g.season = ? GROUP BY pg.game_id, pg.team_id`,
      args: [season],
    },
    { sql: "DELETE FROM player_seasons WHERE season = ?", args: [season] },
    {
      // MAX(date || team_id) picks the team from the player's most recent game of the season.
      sql: `INSERT INTO player_seasons (season, type, player_id, team_id, teams, gp, gs, ${STATS.join(", ")}, pm,
          t_min, t_fgm, t_fga, t_fta, t_orb, t_drb, t_tov, o_orb, o_drb)
        SELECT pg.season, pg.type, pg.player_id,
          CAST(SUBSTR(MAX(pg.date || pg.team_id), 11) AS INTEGER), GROUP_CONCAT(DISTINCT ts.abbr),
          COUNT(*), SUM(pg.starter), ${sums}, SUM(pg.pm),
          SUM(t.min), SUM(t.fgm), SUM(t.fga), SUM(t.fta), SUM(t.orb), SUM(t.drb), SUM(t.tov), SUM(o.orb), SUM(o.drb)
        FROM games g
        CROSS JOIN player_games pg ON pg.game_id = g.id
        JOIN team_games t ON t.season = pg.season AND t.type = pg.type AND t.team_id = pg.team_id AND t.game_id = pg.game_id
        JOIN team_games o ON o.season = pg.season AND o.type = pg.type AND o.team_id = pg.opp_id AND o.game_id = pg.game_id
        JOIN team_seasons ts ON ts.season = pg.season AND ts.team_id = pg.team_id
        WHERE g.season = ? GROUP BY pg.player_id, pg.type`,
      args: [season],
    },
    {
      sql: `UPDATE team_seasons SET wins = ${record(">", "<")}, losses = ${record("<", ">")} WHERE season = ?`,
      args: [season],
    },
    {
      sql: `UPDATE players SET first_season = MIN(COALESCE(first_season, ?1), ?1), last_season = MAX(COALESCE(last_season, ?1), ?1)
        WHERE id IN (SELECT player_id FROM player_seasons WHERE season = ?1)
          AND (first_season IS NULL OR first_season > ?1 OR last_season < ?1)`,
      args: [season],
    },
  ], "write");
}

/** Finished games with no box score, or whose player points do not add up to the final score. */
export async function suspectGames(db: Client, from: number, to: number): Promise<GameRow[]> {
  const { rows, columns } = await db.execute({
    sql: `SELECT g.* FROM games g
      LEFT JOIN team_games h ON h.season = g.season AND h.type = g.type AND h.team_id = g.home_id AND h.game_id = g.id
      LEFT JOIN team_games a ON a.season = g.season AND a.type = g.type AND a.team_id = g.away_id AND a.game_id = g.id
      WHERE g.season BETWEEN ? AND ? AND g.status = 'final' AND g.type <> 1
        AND (h.pts IS NOT g.home_score OR a.pts IS NOT g.away_score)`,
    args: [from, to],
  });
  return rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i]])) as unknown as GameRow);
}

export async function startRun(db: Client, kind: string): Promise<number> {
  const r = await db.execute({
    sql: "INSERT INTO ingest_runs (kind, started_at, status) VALUES (?, ?, 'running')",
    args: [kind, new Date().toISOString()],
  });
  return Number(r.lastInsertRowid);
}

export async function finishRun(db: Client, id: number, status: "ok" | "failed", games: number, message: string) {
  await db.execute({
    sql: "UPDATE ingest_runs SET finished_at = ?, status = ?, games = ?, message = ? WHERE id = ?",
    args: [new Date().toISOString(), status, games, message.slice(0, 500), id],
  });
}
