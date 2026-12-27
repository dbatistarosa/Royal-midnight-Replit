import { format } from "@/lib/formatDate";
import type { Language } from "@/lib/i18n";

/** Every pickup happens in Florida, so every pickup time is typed and shown in
 *  this zone, whatever zone the device is in. (The Panhandle is on Central
 *  time; we neither pick up nor quote local times there.) */
export const FLORIDA_TIME_ZONE = "America/New_York";
export const FLORIDA_TIME_LABEL = "Florida time (ET)";

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: FLORIDA_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function floridaParts(date: Date) {
  const parts = partsFormatter.formatToParts(date);
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/** How far Florida's clock is from UTC at that instant, in milliseconds. */
function offsetAt(utcMs: number): number {
  const p = floridaParts(new Date(utcMs));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

/** "2026-07-10" + "15:00" on a Florida clock → the UTC instant, or null. */
export function floridaWallTimeToIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(time);
  if (!d || !t) return null;
  const [year, month, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hour, minute] = [Number(t[1]), Number(t[2])];
  if (hour > 23 || minute > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wall);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;

  // Try the offset in force before and after any nearby clock change. When both
  // are valid (the repeated hour in November) the earlier instant wins, so the
  // chauffeur is early rather than late.
  const before = offsetAt(wall - 24 * 60 * 60 * 1000);
  const after = offsetAt(wall + 24 * 60 * 60 * 1000);
  for (const offset of [before, after]) {
    const candidate = wall - offset;
    if (offsetAt(candidate) === offset) return new Date(candidate).toISOString();
  }
  // The skipped hour in March: 2:30 AM becomes 3:30 AM, as phones do.
  return new Date(wall - before).toISOString();
}

/** Value of an `<input type="datetime-local">`, read as Florida time. */
export function floridaInputToIso(value: string): string | null {
  const [date = "", time = ""] = value.split("T");
  return floridaWallTimeToIso(date, time);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The inverse of floridaInputToIso(), for filling an edit form. */
export function isoToFloridaInput(iso: string | Date): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const p = floridaParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** date-fns format(), but always on a Florida clock. Uses the language on
 *  screen unless one is given. */
export function formatFlorida(value: string | number | Date, pattern: string, language?: Language): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const p = floridaParts(date);
  // A Date whose *device-local* fields are Florida's: only ever formatted.
  return format(new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second), pattern, language);
}

/** Midnight (device clock) of today's Florida date, for the calendar picker. */
export function floridaToday(now: Date = new Date()): Date {
  const p = floridaParts(now);
  return new Date(p.year, p.month - 1, p.day);
}

/** The day picked in the calendar as "YYYY-MM-DD". Calendar cells are
 *  device-local dates, so this must not be converted between zones. */
export function floridaCalendarDate(picked: Date): string {
  return format(picked, "yyyy-MM-dd");
}
