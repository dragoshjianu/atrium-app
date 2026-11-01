// Dates and times of a visit as the interface and the emails show them (docs/app.md, X11). Pure, so that Vitest covers
// it. A visit's dates are days of the site's calendar and its times are wall-clock times there, so they are formatted
// as they are, never moved through a time zone.

const day = (value: string) => new Date(`${value}T00:00:00Z`);

const LONG = new Intl.DateTimeFormat("en", { dateStyle: "full", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

// "Tuesday, November 3, 2026".
export function longDate(value: string): string {
  return LONG.format(day(value));
}

// "Nov 3, 2026".
export function shortDate(value: string): string {
  return SHORT.format(day(value));
}

// HH:MM of a time from the database (HH:MM:SS) or the form (HH:MM).
export function shortTime(value: string): string {
  return value.slice(0, 5);
}

// One day, or the first and the last day.
export function dateRange(start: string, end: string, format: (value: string) => string, join: (a: string, b: string) => string): string {
  return start === end ? format(start) : join(format(start), format(end));
}

// The times of a visit, or null when it has none.
export function timeRange(start: string | null, end: string | null): { start: string; end: string } | null {
  return start === null || end === null ? null : { start: shortTime(start), end: shortTime(end) };
}
