/** Fresh data: ESPN's public JSON, the same feed the bulk files are built from, so ids match. */
import { addDays, easternDate } from "../../lib/season";
import { fetchRetry } from "./http";
import {
  clearFakePlusMinus, didNotPlay, gameStatus, gameType, isNbaTeam,
  type BoxLine, type GameRow, type PlayerStub,
} from "./types";

const API = "https://site.api.espn.com/apis";
const SITE = `${API}/site/v2/sports/basketball/nba`;
const getJson = async (url: string) => (await fetchRetry(url)).json();

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped third-party JSON */

export function parseScoreboard(json: any): GameRow[] {
  const games: GameRow[] = [];
  for (const e of json.events ?? []) {
    const c = e.competitions?.[0];
    const home = c?.competitors?.find((t: any) => t.homeAway === "home");
    const away = c?.competitors?.find((t: any) => t.homeAway === "away");
    if (!home || !away || !isNbaTeam(+home.team.id) || !isNbaTeam(+away.team.id)) continue;
    const note = c.notes?.[0]?.headline?.trim() || null;
    const status = gameStatus(c.status.type.name);
    const played = status === "final";
    games.push({
      id: +e.id, season: e.season.year, type: gameType(e.season.type, note), date: easternDate(new Date(e.date)),
      start_utc: e.date, status, home_id: +home.team.id, away_id: +away.team.id,
      home_score: played ? +home.score : null, away_score: played ? +away.score : null, note,
    });
  }
  return games;
}

export const scoreboard = async (date: string) =>
  parseScoreboard(await getJson(`${SITE}/scoreboard?dates=${date.replaceAll("-", "")}`));

const pair = (s = ""): [number, number] => {
  const [a, b] = s.split("-").map(Number);
  return [a || 0, b || 0];
};

export function parseBoxScore(json: any, game: GameRow): { lines: BoxLine[]; players: PlayerStub[] } {
  const lines: BoxLine[] = [];
  const players: PlayerStub[] = [];
  for (const side of json.boxscore?.players ?? []) {
    const team_id = +side.team.id;
    const home = team_id === game.home_id;
    const block = side.statistics?.[0];
    for (const a of block?.athletes ?? []) {
      if (a.didNotPlay || !a.stats?.length) continue;
      const stat: Record<string, string> = Object.fromEntries(block.keys.map((k: string, i: number) => [k, a.stats[i]]));
      const n = (k: string) => Number(stat[k]) || 0;
      const [fgm, fga] = pair(stat["fieldGoalsMade-fieldGoalsAttempted"]);
      const [tpm, tpa] = pair(stat["threePointFieldGoalsMade-threePointFieldGoalsAttempted"]);
      const [ftm, fta] = pair(stat["freeThrowsMade-freeThrowsAttempted"]);
      const line: BoxLine = {
        player_id: +a.athlete.id, game_id: game.id, season: game.season, type: game.type, date: game.date,
        team_id, opp_id: home ? game.away_id : game.home_id, home: home ? 1 : 0, starter: a.starter ? 1 : 0,
        min: n("minutes"), pts: n("points"), fgm, fga, tpm, tpa, ftm, fta,
        orb: n("offensiveRebounds"), drb: n("defensiveRebounds"), reb: n("rebounds"), ast: n("assists"),
        stl: n("steals"), blk: n("blocks"), tov: n("turnovers"), pf: n("fouls"), pm: n("plusMinus"),
      };
      if (didNotPlay(line)) continue;
      lines.push(line);
      players.push({
        id: line.player_id, name: a.athlete.displayName,
        position: a.athlete.position?.abbreviation ?? null, headshot: a.athlete.headshot?.href ?? null,
      });
    }
  }
  clearFakePlusMinus(lines);
  return { lines, players };
}

export const boxScore = async (game: GameRow) =>
  parseBoxScore(await getJson(`${SITE}/summary?event=${game.id}`), game);

export interface RosterPlayer extends PlayerStub {
  team_id: number; jersey: string | null; height_in: number | null; weight_lb: number | null;
  birth_date: string | null; college: string | null; injury: string | null;
}

export async function roster(team_id: number): Promise<RosterPlayer[]> {
  const json = await getJson(`${SITE}/teams/${team_id}/roster`);
  return (json.athletes ?? []).map((a: any) => ({
    id: +a.id, name: a.displayName, position: a.position?.abbreviation ?? null, headshot: a.headshot?.href ?? null,
    team_id, jersey: a.jersey ?? null, height_in: a.height ?? null, weight_lb: a.weight ?? null,
    birth_date: a.dateOfBirth?.slice(0, 10) ?? null, college: a.college?.name ?? null,
    injury: a.injuries?.[0]?.status ?? null,
  }));
}

export interface TeamInfo {
  id: number; abbr: string; name: string; short_name: string;
  color: string | null; logo: string | null; conference: string | null;
}

export async function teams(): Promise<TeamInfo[]> {
  const [list, standings] = await Promise.all([
    getJson(`${SITE}/teams?limit=40`),
    getJson(`${API}/v2/sports/basketball/nba/standings`),
  ]);
  const conference = new Map<number, string>();
  for (const c of standings.children ?? []) {
    for (const e of c.standings?.entries ?? []) conference.set(+e.team.id, /east/i.test(c.name) ? "East" : "West");
  }
  return list.sports[0].leagues[0].teams
    .map(({ team: t }: any) => ({
      id: +t.id, abbr: t.abbreviation, name: t.displayName, short_name: t.shortDisplayName,
      color: t.color ? `#${t.color}` : null, logo: t.logos?.[0]?.href ?? null, conference: conference.get(+t.id) ?? null,
    }))
    .filter((t: TeamInfo) => isNbaTeam(t.id));
}

export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
