/** SQLite schema. Every statement is idempotent, so it is safe to run on each ingest. */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY, abbr TEXT NOT NULL, name TEXT NOT NULL, short_name TEXT NOT NULL,
    color TEXT, logo TEXT, conference TEXT)`,
  // Franchise identity and results per season (so 2003 shows SEA, not OKC).
  `CREATE TABLE IF NOT EXISTS team_seasons (
    season INTEGER NOT NULL, team_id INTEGER NOT NULL, abbr TEXT NOT NULL, name TEXT NOT NULL,
    wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (season, team_id)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, search TEXT NOT NULL, position TEXT, team_id INTEGER,
    jersey TEXT, height_in INTEGER, weight_lb INTEGER, birth_date TEXT, college TEXT,
    headshot TEXT, injury TEXT, active INTEGER NOT NULL DEFAULT 0,
    first_season INTEGER, last_season INTEGER)`,
  `CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY, season INTEGER NOT NULL, type INTEGER NOT NULL, date TEXT NOT NULL,
    start_utc TEXT NOT NULL, status TEXT NOT NULL, home_id INTEGER NOT NULL, away_id INTEGER NOT NULL,
    home_score INTEGER, away_score INTEGER, note TEXT)`,
  `CREATE INDEX IF NOT EXISTS games_date ON games (date)`,
  `CREATE INDEX IF NOT EXISTS games_season ON games (season, type)`,
  `CREATE TABLE IF NOT EXISTS player_games (
    player_id INTEGER NOT NULL, game_id INTEGER NOT NULL, season INTEGER NOT NULL, type INTEGER NOT NULL,
    date TEXT NOT NULL, team_id INTEGER NOT NULL, opp_id INTEGER NOT NULL, home INTEGER NOT NULL,
    starter INTEGER NOT NULL, min INTEGER NOT NULL, pts INTEGER NOT NULL,
    fgm INTEGER NOT NULL, fga INTEGER NOT NULL, tpm INTEGER NOT NULL, tpa INTEGER NOT NULL,
    ftm INTEGER NOT NULL, fta INTEGER NOT NULL, orb INTEGER NOT NULL, drb INTEGER NOT NULL,
    reb INTEGER NOT NULL, ast INTEGER NOT NULL, stl INTEGER NOT NULL, blk INTEGER NOT NULL,
    tov INTEGER NOT NULL, pf INTEGER NOT NULL, pm INTEGER,
    PRIMARY KEY (player_id, game_id)) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS player_games_game ON player_games (game_id)`,
  // Team totals per game: needed for usage, rebound/assist rates, possessions and opponent defence.
  `CREATE TABLE IF NOT EXISTS team_games (
    season INTEGER NOT NULL, type INTEGER NOT NULL, team_id INTEGER NOT NULL, game_id INTEGER NOT NULL,
    opp_id INTEGER NOT NULL, min INTEGER NOT NULL, pts INTEGER NOT NULL,
    fgm INTEGER NOT NULL, fga INTEGER NOT NULL, tpm INTEGER NOT NULL, tpa INTEGER NOT NULL,
    ftm INTEGER NOT NULL, fta INTEGER NOT NULL, orb INTEGER NOT NULL, drb INTEGER NOT NULL,
    reb INTEGER NOT NULL, ast INTEGER NOT NULL, stl INTEGER NOT NULL, blk INTEGER NOT NULL,
    tov INTEGER NOT NULL, pf INTEGER NOT NULL,
    PRIMARY KEY (season, type, team_id, game_id)) WITHOUT ROWID`,
  // Season totals, plus team/opponent totals over the games the player appeared in (t_*, o_*).
  `CREATE TABLE IF NOT EXISTS player_seasons (
    season INTEGER NOT NULL, type INTEGER NOT NULL, player_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL, teams TEXT NOT NULL, gp INTEGER NOT NULL, gs INTEGER NOT NULL,
    min INTEGER NOT NULL, pts INTEGER NOT NULL, fgm INTEGER NOT NULL, fga INTEGER NOT NULL,
    tpm INTEGER NOT NULL, tpa INTEGER NOT NULL, ftm INTEGER NOT NULL, fta INTEGER NOT NULL,
    orb INTEGER NOT NULL, drb INTEGER NOT NULL, reb INTEGER NOT NULL, ast INTEGER NOT NULL,
    stl INTEGER NOT NULL, blk INTEGER NOT NULL, tov INTEGER NOT NULL, pf INTEGER NOT NULL, pm INTEGER,
    t_min INTEGER NOT NULL, t_fgm INTEGER NOT NULL, t_fga INTEGER NOT NULL, t_fta INTEGER NOT NULL,
    t_orb INTEGER NOT NULL, t_drb INTEGER NOT NULL, t_tov INTEGER NOT NULL,
    o_orb INTEGER NOT NULL, o_drb INTEGER NOT NULL,
    PRIMARY KEY (season, type, player_id)) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS player_seasons_player ON player_seasons (player_id)`,
  `CREATE TABLE IF NOT EXISTS ingest_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, started_at TEXT NOT NULL,
    finished_at TEXT, status TEXT NOT NULL, games INTEGER NOT NULL DEFAULT 0, message TEXT)`,
];
