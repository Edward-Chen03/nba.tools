/**
 * Historical data: SportsDataverse's public release files (CC BY 4.0), built nightly from ESPN.
 * https://github.com/sportsdataverse/sportsdataverse-data
 */
import { parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { fetchRetry } from "./http";
import {
  clearFakePlusMinus, didNotPlay, gameStatus, gameType, isNbaTeam,
  type BoxLine, type GameRow, type PlayerStub,
} from "./types";

const BASE = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download";
type Row = Record<string, unknown>;

async function readParquet(url: string): Promise<Row[]> {
  const file = await (await fetchRetry(url, 60_000)).arrayBuffer();
  return (await parquetReadObjects({ file, compressors })) as Row[];
}

const int = (v: unknown) => {
  const n = Number(v);
  return v == null || !Number.isFinite(n) ? 0 : Math.round(n);
};
const text = (v: unknown) => (v == null ? null : String(v).trim() || null);
const day = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);

export interface BulkTeam { id: number; abbr: string; name: string }

export async function bulkSchedule(season: number) {
  const rows = await readParquet(`${BASE}/espn_nba_schedules/nba_schedule_${season}.parquet`);
  const games: GameRow[] = [];
  const teams = new Map<number, BulkTeam>();
  for (const r of rows) {
    const home_id = int(r.home_id), away_id = int(r.away_id);
    if (!isNbaTeam(home_id) || !isNbaTeam(away_id)) continue;
    const note = text(r.notes_headline);
    const status = gameStatus(String(r.status_type_name));
    const played = status === "final";
    games.push({
      id: int(r.game_id), season, type: gameType(int(r.season_type), note), date: day(r.game_date),
      start_utc: String(r.date), status, home_id, away_id,
      home_score: played ? int(r.home_score) : null, away_score: played ? int(r.away_score) : null, note,
    });
    for (const side of ["home", "away"]) {
      const id = int(r[`${side}_id`]);
      teams.set(id, { id, abbr: String(r[`${side}_abbreviation`]), name: String(r[`${side}_display_name`]) });
    }
  }
  return { games, teams: [...teams.values()] };
}

export async function bulkBoxScores(season: number) {
  const rows = await readParquet(`${BASE}/espn_nba_player_boxscores/player_box_${season}.parquet`);
  const lines: BoxLine[] = [];
  const players = new Map<number, PlayerStub>();
  const teams = new Map<number, BulkTeam>();
  for (const r of rows) {
    const team_id = int(r.team_id), opp_id = int(r.opponent_team_id), player_id = int(r.athlete_id);
    if (!isNbaTeam(team_id) || !isNbaTeam(opp_id) || !player_id) continue;
    // The name on the box score is the one the franchise used that season.
    teams.set(team_id, { id: team_id, abbr: String(r.team_abbreviation), name: String(r.team_display_name) });
    if (r.did_not_play) continue;
    const line: BoxLine = {
      player_id, game_id: int(r.game_id), season, type: int(r.season_type), date: day(r.game_date),
      team_id, opp_id, home: r.home_away === "home" ? 1 : 0, starter: r.starter ? 1 : 0,
      min: int(r.minutes), pts: int(r.points),
      fgm: int(r.field_goals_made), fga: int(r.field_goals_attempted),
      tpm: int(r.three_point_field_goals_made), tpa: int(r.three_point_field_goals_attempted),
      ftm: int(r.free_throws_made), fta: int(r.free_throws_attempted),
      orb: int(r.offensive_rebounds), drb: int(r.defensive_rebounds), reb: int(r.rebounds),
      ast: int(r.assists), stl: int(r.steals), blk: int(r.blocks), tov: int(r.turnovers), pf: int(r.fouls),
      pm: int(r.plus_minus),
    };
    if (didNotPlay(line)) continue;
    lines.push(line);
    players.set(player_id, {
      id: player_id, name: String(r.athlete_display_name),
      position: text(r.athlete_position_abbreviation), headshot: text(r.athlete_headshot_href),
    });
  }
  clearFakePlusMinus(lines);
  return { lines, players: [...players.values()], teams: [...teams.values()] };
}
