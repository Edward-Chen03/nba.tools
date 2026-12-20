import { CUP_FINAL, REGULAR } from "../../lib/season";

export type GameStatus = "scheduled" | "live" | "final" | "postponed";

export interface GameRow {
  id: number; season: number; type: number; date: string; start_utc: string; status: GameStatus;
  home_id: number; away_id: number; home_score: number | null; away_score: number | null; note: string | null;
}

export interface BoxLine {
  player_id: number; game_id: number; season: number; type: number; date: string;
  team_id: number; opp_id: number; home: number; starter: number; min: number; pts: number;
  fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number;
  orb: number; drb: number; reb: number; ast: number; stl: number; blk: number;
  tov: number; pf: number; pm: number | null;
}

/** What a box score tells us about a player. Rosters add the rest. */
export interface PlayerStub { id: number; name: string; position: string | null; headshot: string | null }

/** ESPN ids 1-30 are the NBA franchises. Anything else is an All-Star or exhibition side. */
export const isNbaTeam = (id: number) => id >= 1 && id <= 30;

/** The Cup final is tagged as a regular-season game but does not count in NBA statistics. */
export function gameType(espnType: number, note: string | null): number {
  const cupFinal = /(NBA Cup|In-Season Tournament)\W+Championship/i.test(note ?? "");
  return espnType === REGULAR && cupFinal ? CUP_FINAL : espnType;
}

export function gameStatus(name: string): GameStatus {
  if (/POSTPONED|CANCELED|CANCELLED|FORFEIT/.test(name)) return "postponed";
  if (/FINAL/.test(name)) return "final";
  if (/SCHEDULED/.test(name)) return "scheduled";
  return "live";
}

/** Listed on the box score but never checked in. */
export function didNotPlay(l: BoxLine): boolean {
  return l.min + l.pts + l.fga + l.fta + l.reb + l.ast + l.stl + l.blk + l.tov + l.pf === 0;
}

/** Early seasons report 0 for every player's plus-minus. Treat that as missing, not as zero. */
export function clearFakePlusMinus(lines: BoxLine[]): void {
  const real = new Set(lines.filter((l) => l.pm).map((l) => l.game_id));
  for (const l of lines) if (!real.has(l.game_id)) l.pm = null;
}

/** True when both teams' player points add up to the final score. */
export function addsUp(game: GameRow, lines: BoxLine[]): boolean {
  const points = (team: number) => lines.reduce((sum, l) => sum + (l.team_id === team ? l.pts : 0), 0);
  return points(game.home_id) === game.home_score && points(game.away_id) === game.away_score;
}
