/**
 * Loads historical seasons from the bulk files. Run once on a new database:
 *   npm run backfill                every season since 1993-94
 *   npm run backfill -- 2020 2027   a range of seasons
 * Seasons already loaded are skipped unless --force is given, so an interrupted run can resume.
 */
import { db } from "../lib/db";
import { FIRST_SEASON, easternDate, seasonForDate } from "../lib/season";
import { bulkBoxScores, bulkSchedule } from "./ingest/bulk";
import * as espn from "./ingest/espn";
import { mapLimit } from "./ingest/http";
import * as store from "./ingest/store";
import { addsUp } from "./ingest/types";

const DOWNLOAD_AHEAD = 3;

async function load(season: number) {
  const [schedule, box] = await Promise.all([bulkSchedule(season), bulkBoxScores(season)]);
  return { schedule, box };
}

/** The bulk files miss a few games and players. ESPN's own box score usually has them. */
async function repair(client: ReturnType<typeof db>, from: number, to: number) {
  const suspects = await store.suspectGames(client, from, to);
  const boxes = await mapLimit(suspects, 3, async (game) => {
    try {
      return { game, ...(await espn.boxScore(game)) };
    } catch {
      return { game, lines: [], players: [] }; // no box score exists for some old games
    }
  });
  const fixed = boxes.filter(({ game, lines }) => addsUp(game, lines));
  for (const { game, lines, players } of fixed) {
    await store.savePlayers(client, players);
    await store.replaceBoxScore(client, game.id, lines);
  }
  for (const s of new Set(fixed.map(({ game }) => game.season))) await store.rebuildSeason(client, s);
  console.log(`Repaired ${fixed.length} of ${suspects.length} incomplete games from ESPN`);
}

async function main() {
  const force = process.argv.includes("--force");
  const [from = FIRST_SEASON, to = seasonForDate(easternDate())] = process.argv.slice(2).map(Number).filter(Boolean);
  const client = db();
  await store.migrate(client);
  const run = await store.startRun(client, "backfill");
  let total = 0;
  try {
    await store.saveTeams(client, await espn.teams());
    const loaded = await client.execute("SELECT DISTINCT season FROM player_seasons");
    const done = new Set(loaded.rows.map((r) => Number(r.season)));
    const seasons: number[] = [];
    for (let s = from; s <= to; s++) if (force || !done.has(s)) seasons.push(s);
    console.log(`Loading ${seasons.length} seasons`);

    // Download the next few seasons while the current one is being written.
    const pending = new Map<number, ReturnType<typeof load>>();
    for (const [i, season] of seasons.entries()) {
      for (const s of seasons.slice(i, i + DOWNLOAD_AHEAD)) {
        if (pending.has(s)) continue;
        const job = load(s);
        job.catch(() => {}); // reported by the await below
        pending.set(s, job);
      }
      const { schedule, box } = await pending.get(season)!;
      pending.delete(season);

      // The schedule knows which game was the Cup final; the box score file does not.
      const types = new Map(schedule.games.map((g) => [g.id, g.type]));
      const lines = box.lines.filter((l) => types.has(l.game_id));
      for (const l of lines) l.type = types.get(l.game_id)!;

      await store.saveGames(client, schedule.games, true);
      await store.saveTeamSeasons(client, season, [...schedule.teams, ...box.teams]);
      await store.savePlayers(client, box.players);
      await store.clearBoxScores(client, season);
      await store.insertBoxScores(client, lines);
      await store.rebuildSeason(client, season);

      const games = new Set(lines.map((l) => l.game_id)).size;
      const orphans = box.lines.length - lines.length;
      total += games;
      console.log(
        `${season}: ${games} games, ${lines.length} lines` +
          (orphans ? `, skipped ${orphans} lines with no scheduled game` : ""),
      );
    }
    await repair(client, from, to);
    await store.finishRun(client, run, "ok", total, `seasons ${from}-${to}`);
  } catch (err) {
    await store.finishRun(client, run, "failed", total, String(err));
    throw err;
  }
  console.log("Done. Run `npm run ingest` to fetch rosters and the latest games.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
