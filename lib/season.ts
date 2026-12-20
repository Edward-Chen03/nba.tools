/** Seasons are keyed by the year they end in: 2027 is 2026-27. */
export const FIRST_SEASON = 1994;

/** ESPN's season types, plus our own 6 for the NBA Cup final, which counts in no statistics. */
export const REGULAR = 2;
export const PLAYOFFS = 3;
export const PLAY_IN = 5;
export const CUP_FINAL = 6;

export function seasonLabel(season: number): string {
  return `${season - 1}-${String(season % 100).padStart(2, "0")}`;
}

/** Calendar date in US Eastern time, which is how the NBA dates its games. */
export function easternDate(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(at);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** A new season starts in October; until then the last completed one is current. */
export function seasonForDate(date: string): number {
  const [year, month] = date.split("-").map(Number);
  return month >= 10 ? year + 1 : year;
}
