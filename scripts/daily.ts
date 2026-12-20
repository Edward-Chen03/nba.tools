/**
 * Nightly update, run by .github/workflows/daily.yml. Safe to run any number of times:
 * it resumes from the last good run, so a missed night is picked up by the next one.
 */
import { db } from "../lib/db";
import { addDays, easternDate, seasonForDate } from "../lib/season";
import { bulkSchedule } from "./ingest/bulk";
import * as espn from "./ingest/espn";
import { mapLimit } from "./ingest/http";
import * as store from "./ingest/store";
import { addsUp } from "./ingest/types";

const LOOKBACK_DAYS = 3; // box scores are corrected for a day or two after a game
const LOOKAHEAD_DAYS = 7;
const MAX_GAP_DAYS = 120;
const CONCURRENCY = 3; // stay polite
const PRESEASON = 1;

async function main() {
  const client = db();
  await store.migrate(client);
  const run = await store.startRun(client, "daily");
  const warnings: string[] = [];
  let saved = 0;
  try {
    const today = easternDate();
    const season = seasonForDate(today);
    const teams = await espn.teams();
    await store.saveTeams(client, teams);

    // Full-season schedule. Only needed for dates beyond the ESPN window, so a failure is not fatal.
    try {
      await store.saveGames(client, (await bulkSchedule(season)).games, true);
    } catch (err) {
      warnings.push(`schedule file: ${err instanceof Error ? err.message : err}`);
    }

    // Resume from the last good run or the last loaded game, whichever is older.
    // In the off-season the last game is months back, so a recent good run is enough.
    const { rows } = await client.execute(`SELECT
      (SELECT SUBSTR(MAX(started_at), 1, 10) FROM ingest_runs WHERE kind = 'daily' AND status = 'ok') AS ok,
      (SELECT MAX(date) FROM games g WHERE EXISTS (SELECT 1 FROM player_games p WHERE p.game_id = g.id)) AS loaded`);
    const since = String(rows[0].ok ?? rows[0].loaded ?? "");
    const from = addDays(since || today, -LOOKBACK_DAYS);
    if (!since || from < addDays(today, -MAX_GAP_DAYS)) {
      throw new Error("The database is empty or too far behind. Run `npm run backfill` first.");
    }

    const days = espn.dateRange(from, addDays(today, LOOKAHEAD_DAYS));
    const games = (await mapLimit(days, CONCURRENCY, espn.scoreboard)).flat();
    await store.saveGames(client, games, false);

    const finals = games.filter((g) => g.status === "final" && g.type !== PRESEASON);
    const seasons = [...new Set(finals.map((g) => g.season))];
    for (const s of seasons) await store.saveTeamSeasons(client, s, teams);

    const boxes = await mapLimit(finals, CONCURRENCY, async (game) => ({ game, ...(await espn.boxScore(game)) }));
    for (const { game, lines, players } of boxes) {
      if (!lines.length) {
        warnings.push(`${game.id}: no box score yet`);
        continue;
      }
      if (!addsUp(game, lines)) {
        warnings.push(`${game.id}: player points do not match the final score`);
      }
      await store.savePlayers(client, players);
      await store.replaceBoxScore(client, game.id, lines);
      saved++;
    }
    if (finals.length && !saved) throw new Error(`${finals.length} finished games but no box scores could be read`);
    for (const s of seasons) await store.rebuildSeason(client, s);

    const rosters = await mapLimit(teams.map((t) => t.id), CONCURRENCY, espn.roster);
    if (rosters.length === 30 && rosters.every((r) => r.length >= 8)) await store.saveRosters(client, rosters.flat());
    else warnings.push("rosters incomplete, kept the previous ones");

    const message = [`${from} to ${today}`, ...warnings].join("; ");
    await store.finishRun(client, run, "ok", saved, message);
    console.log(`Saved ${saved} games (${message})`);
  } catch (err) {
    await store.finishRun(client, run, "failed", saved, String(err));
    throw err;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
