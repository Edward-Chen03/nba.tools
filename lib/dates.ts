/** Formats a YYYY-MM-DD calendar date without shifting it across time zones. */
export const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

export const longDate = (date: string) => formatDate(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

export const tipOff = (utc: string) =>
  `${new Date(utc).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET`;

export function age(birth: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? years - 1 : years;
}
