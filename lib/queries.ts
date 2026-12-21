import "server-only";
import { unstable_cache } from "next/cache";
import { query } from "./db";
import { STAT_KEYS, type StatKey } from "./foresight";
import type { Result } from "./matchup";
import type { LeagueRow, PlayerSeason } from "./metrics";
import { searchKey } from "./search";
import { easternDate } from "./season";

/** Data changes once a night, so results are cached for half an hour across all visitors. */
const CACHE_SECONDS = 1800;
function cached<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R>) {
  return unstable_cache(fn, [name], { revalidate: CACHE_SECONDS, tags: ["nba"] });
}

export interface Team { id: number; abbr: string; name: string; short_name: string; color: string | null; logo: string | null; conference: string | null }
export const getTeams = cached("teams", () => query<Team>("SELECT * FROM teams ORDER BY name"));

/** Seasons with regular-season data, newest first. */
export const getSeasons = cached("seasons", async () =>
  (await query<{ season: number }>("SELECT DISTINCT season FROM team_games WHERE type = 2 ORDER BY season DESC")).map((r) => r.season));

export const getLeague = cached("league", (season: number, type: number) =>
  query<LeagueRow>(
    `SELECT s.*, p.name, p.position, p.headshot FROM player_seasons s JOIN players p ON p.id = s.player_id
     WHERE s.season = ? AND s.type = ? ORDER BY s.pts DESC`, [season, type]));

export interface Player {
  id: number; name: string; position: string | null; team_id: number | null; jersey: string | null;
  height_in: number | null; weight_lb: number | null; birth_date: string | null; college: string | null;
  headshot: string | null; injury: string | null; active: number; first_season: number | null; last_season: number | null;
  team_abbr: string | null; team_name: string | null; team_color: string | null; team_logo: string | null;
}
const PLAYER_COLUMNS = `p.id, p.name, p.position, p.team_id, p.jersey, p.height_in, p.weight_lb, p.birth_date, p.college,
  p.headshot, p.injury, p.active, p.first_season, p.last_season,
  t.abbr AS team_abbr, t.name AS team_name, t.color AS team_color, t.logo AS team_logo`;

export const getPlayer = cached("player", async (id: number) =>
  (await query<Player>(`SELECT ${PLAYER_COLUMNS} FROM players p LEFT JOIN teams t ON t.id = p.team_id WHERE p.id = ?`, [id]))[0] ?? null);

export const PAGE_SIZE = 30;
export interface PlayerFilter { q: string; team: number; position: string; all: boolean; page: number }

export const findPlayers = cached("find", async (f: PlayerFilter) => {
  const where: string[] = [];
  const args: (string | number)[] = [];
  // Every word must match somewhere, so "james lebron" works too. LIKE wildcards are stripped.
  for (const word of searchKey(f.q).replace(/[%_]/g, "").split(/\s+/).filter(Boolean).slice(0, 5)) {
    where.push("p.search LIKE ?");
    args.push(`%${word}%`);
  }
  if (!f.all) where.push("p.active = 1");
  if (f.team) { where.push("p.team_id = ?"); args.push(f.team); }
  if (f.position) { where.push("p.position LIKE ?"); args.push(`%${f.position}%`); }
  const from = `FROM players p LEFT JOIN teams t ON t.id = p.team_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`;
  const [players, [{ n }]] = await Promise.all([
    query<Player>(`SELECT ${PLAYER_COLUMNS} ${from} ORDER BY p.name LIMIT ? OFFSET ?`, [...args, PAGE_SIZE, (f.page - 1) * PAGE_SIZE]),
    query<{ n: number }>(`SELECT COUNT(*) AS n ${from}`, args),
  ]);
  return { players, total: n };
});

export interface PlayerOption { id: number; name: string; team: string | null; headshot: string | null; last_season: number | null }
const SUGGEST_SIZE = 30;
/** Type-ahead: current players first, then the most recent. The id settles ties, so pages never overlap. */
export const suggestPlayers = cached("suggest", (q: string, activeOnly: boolean, offset: number) => {
  const words = searchKey(q).replace(/[%_]/g, "").split(/\s+/).filter(Boolean).slice(0, 5);
  return query<PlayerOption>(
    `SELECT p.id, p.name, t.abbr AS team, p.headshot, p.last_season FROM players p LEFT JOIN teams t ON t.id = p.team_id
     WHERE p.last_season IS NOT NULL ${activeOnly ? "AND p.active = 1" : ""} ${words.map(() => "AND p.search LIKE ?").join(" ")}
     ORDER BY p.active DESC, p.last_season DESC, p.name, p.id LIMIT ? OFFSET ?`, [...words.map((w) => `%${w}%`), SUGGEST_SIZE, offset]);
});

export const getPlayerSeasons = cached("player-seasons", (id: number) =>
  query<PlayerSeason>("SELECT * FROM player_seasons WHERE player_id = ? AND type IN (2, 3) ORDER BY season, type", [id]));

export interface PlayerGame {
  game_id: number; season: number; type: number; date: string; home: number; starter: number; opp_id: number; team_id: number;
  min: number; pts: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number;
  orb: number; drb: number; reb: number; ast: number; stl: number; blk: number; tov: number; pf: number; pm: number | null;
  opp: string; team: string; own_score: number; opp_score: number;
}
const PLAYER_GAMES = `SELECT pg.*, o.abbr AS opp, ts.abbr AS team,
    CASE pg.home WHEN 1 THEN g.home_score ELSE g.away_score END AS own_score,
    CASE pg.home WHEN 1 THEN g.away_score ELSE g.home_score END AS opp_score
  FROM player_games pg JOIN games g ON g.id = pg.game_id
  JOIN team_seasons o ON o.season = pg.season AND o.team_id = pg.opp_id
  JOIN team_seasons ts ON ts.season = pg.season AND ts.team_id = pg.team_id`;

export const getGameLog = cached("game-log", (id: number, season: number) =>
  query<PlayerGame>(`${PLAYER_GAMES} WHERE pg.player_id = ? AND pg.season = ? ORDER BY pg.date DESC`, [id, season]));

/** Most recent games first, across seasons. Cup finals count here: they are real games. */
export const getRecentGames = cached("recent-games", (id: number, limit: number) =>
  query<PlayerGame>(`${PLAYER_GAMES} WHERE pg.player_id = ? ORDER BY pg.date DESC LIMIT ?`, [id, limit]));

export interface Game {
  id: number; season: number; type: number; date: string; start_utc: string; status: string; note: string | null;
  home_id: number; away_id: number; home_score: number | null; away_score: number | null;
  home: string; away: string; home_name: string; away_name: string; home_logo: string | null; away_logo: string | null;
}
const GAMES = `SELECT g.*, COALESCE(hs.abbr, h.abbr) AS home, COALESCE(aw.abbr, a.abbr) AS away,
    COALESCE(hs.name, h.name) AS home_name, COALESCE(aw.name, a.name) AS away_name, h.logo AS home_logo, a.logo AS away_logo
  FROM games g JOIN teams h ON h.id = g.home_id JOIN teams a ON a.id = g.away_id
  LEFT JOIN team_seasons hs ON hs.season = g.season AND hs.team_id = g.home_id
  LEFT JOIN team_seasons aw ON aw.season = g.season AND aw.team_id = g.away_id`;

export const getGamesOn = cached("games-on", (date: string) =>
  query<Game>(`${GAMES} WHERE g.date = ? ORDER BY g.start_utc, g.id`, [date]));

export const getGame = cached("game", async (id: number) => (await query<Game>(`${GAMES} WHERE g.id = ?`, [id]))[0] ?? null);

/** The nearest dates with games on either side, for the day picker. */
export const getNearbyDates = cached("nearby-dates", async (date: string) =>
  (await query<{ prev: string | null; next: string | null }>(
    `SELECT (SELECT MAX(date) FROM games WHERE date < ?1) AS prev, (SELECT MIN(date) FROM games WHERE date > ?1) AS next`, [date]))[0]);

export const getLastPlayedDate = cached("last-played", async () =>
  (await query<{ d: string | null }>("SELECT MAX(date) AS d FROM games WHERE status = 'final'"))[0].d);

export interface BoxRow extends Omit<PlayerGame, "opp" | "team" | "own_score" | "opp_score"> { player_id: number; name: string }
export const getBoxScore = cached("box", (gameId: number) =>
  query<BoxRow>(`SELECT pg.*, p.name FROM player_games pg JOIN players p ON p.id = pg.player_id
    WHERE pg.game_id = ? ORDER BY pg.starter DESC, pg.min DESC`, [gameId]));

export interface Standing { team_id: number; abbr: string; name: string; logo: string | null; conference: string | null; wins: number; losses: number; pf: number; pa: number }
export const getStandings = cached("standings", (season: number) =>
  query<Standing>(
    `SELECT ts.team_id, ts.abbr, ts.name, t.logo, t.conference, ts.wins, ts.losses,
       COALESCE(AVG(CASE WHEN g.home_id = ts.team_id THEN g.home_score ELSE g.away_score END), 0) AS pf,
       COALESCE(AVG(CASE WHEN g.home_id = ts.team_id THEN g.away_score ELSE g.home_score END), 0) AS pa
     FROM games g JOIN team_seasons ts ON ts.season = g.season AND ts.team_id IN (g.home_id, g.away_id)
     JOIN teams t ON t.id = ts.team_id
     WHERE g.season = ? AND g.type = 2 AND g.status = 'final'
     GROUP BY ts.team_id ORDER BY 1.0 * ts.wins / (ts.wins + ts.losses) DESC, ts.wins DESC`, [season]));

export const getNextGame = cached("next-game", async (teamId: number, today: string) =>
  (await query<Game>(`${GAMES} WHERE g.date >= ? AND g.status = 'scheduled' AND ? IN (g.home_id, g.away_id) ORDER BY g.start_utc LIMIT 1`, [today, teamId]))[0] ?? null);

export type Allowed = { opp_id: number; games: number } & Record<StatKey, number>;
/** What each team has allowed this season. */
export const getAllowed = cached("allowed-all-stats", (season: number) =>
  query<Allowed>(
    `SELECT opp_id, COUNT(*) AS games, ${STAT_KEYS.map((k) => `SUM(${k}) AS ${k}`).join(", ")}
     FROM team_games WHERE season = ? AND type IN (2, 3, 5) GROUP BY opp_id`, [season]));

/** Every finished game of a season, oldest first, for team ratings. */
export const getResults = cached("results", (season: number) =>
  query<Result & { id: number }>(
    `SELECT id, date, home_id, away_id, home_score, away_score FROM games
     WHERE season = ? AND status = 'final' AND home_score IS NOT NULL ORDER BY date, id`, [season]));

/** The next scheduled game between two teams, either way round. */
export const getNextMeeting = cached("next-meeting", async (a: number, b: number, today: string) =>
  (await query<Game>(
    `${GAMES} WHERE g.date >= ? AND g.status = 'scheduled' AND ((g.home_id = ? AND g.away_id = ?) OR (g.home_id = ? AND g.away_id = ?))
     ORDER BY g.start_utc LIMIT 1`, [today, a, b, b, a]))[0] ?? null);

/** Each team's last game before a date, to tell a back-to-back. */
export const getLastPlayed = cached("last-played-before", async (a: number, b: number, date: string) =>
  query<{ team_id: number; date: string }>(
    `SELECT t.id AS team_id, (SELECT MAX(date) FROM games WHERE date < ?1 AND t.id IN (home_id, away_id) AND status != 'postponed') AS date
     FROM teams t WHERE t.id IN (?2, ?3)`, [date, a, b]));

export const getLastUpdate = cached("last-update", async () =>
  (await query<{ t: string | null }>("SELECT MAX(finished_at) AS t FROM ingest_runs WHERE status = 'ok'"))[0].t);

export const today = () => easternDate();
