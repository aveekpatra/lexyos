/**
 * Day keys ("YYYY-MM-DD", the user's local calendar) and the labels the Mac
 * app shows for them. Everything is computed on the calendar date, never on
 * UTC timestamps, so a late-evening task never slips a day.
 */
import { addDaysToDateStr, localDateStr } from "@/lib/time-utils";

export const today = (): string => localDateStr(new Date());
export const addDays = (day: string, n: number): string => addDaysToDateStr(day, n);

export function dateOf(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / 86_400_000);
}

/**
 * Shared settings the plain helpers read: "Time format" and "Start week on"
 * (0 Sunday, 1 Monday, 6 Saturday). LxDataProvider keeps them current.
 */
const prefs = { use24h: false, weekStartsOn: 1 };
export function applyDayPrefs(next: { use24h: boolean; weekStartsOn: number }) {
  prefs.use24h = next.use24h;
  prefs.weekStartsOn = next.weekStartsOn;
}

/** First day of the week holding `day`, by the account's "Start week on". */
export function weekStart(day: string): string {
  const wd = (dateOf(day).getDay() - prefs.weekStartsOn + 7) % 7;
  return addDays(day, -wd);
}

/** "M T W T F S S", starting on the account's first weekday. */
export function weekdayLetters(): string[] {
  const sundayFirst = ["S", "M", "T", "W", "T", "F", "S"];
  return Array.from({ length: 7 }, (_, i) => sundayFirst[(prefs.weekStartsOn + i) % 7]);
}

export function monthStart(day: string): string {
  return day.slice(0, 8) + "01";
}

export function addMonths(day: string, n: number): string {
  const d = dateOf(monthStart(day));
  d.setMonth(d.getMonth() + n);
  return localDateStr(d);
}

export function range(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, opts);

/** "Today", "Tomorrow", "Yesterday", else the weekday ("Monday"). */
export function heading(day: string): string {
  const t = today();
  if (day === t) return "Today";
  if (day === addDays(t, 1)) return "Tomorrow";
  if (day === addDays(t, -1)) return "Yesterday";
  return fmt({ weekday: "long" }).format(dateOf(day));
}

/** "Dec 18" (the locale's short date without the year). */
export function short(day: string): string {
  return fmt({ month: "short", day: "numeric" }).format(dateOf(day));
}

/** "Wed, Dec 16": a meta-line date. */
export function subtitle(day: string): string {
  const t = today();
  if (day === t) return "Today";
  if (day === addDays(t, 1)) return "Tomorrow";
  if (day === addDays(t, -1)) return "Yesterday";
  return fmt({ weekday: "short", month: "short", day: "numeric" }).format(dateOf(day));
}

/** "Friday 18 December" style long date. */
export function long(day: string): string {
  return fmt({ weekday: "long", day: "numeric", month: "long" }).format(dateOf(day));
}

export function weekdayShort(day: string): string {
  return fmt({ weekday: "short" }).format(dateOf(day));
}

export function dayNumber(day: string): number {
  return Number(day.slice(8, 10));
}

/** "10 am", "10:30 am", or "10:00" on a 24-hour clock (the account's "Time format"), as the Mac does. */
export function formatTime(time: string | undefined | null): string {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  if (prefs.use24h) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function clock(minutes: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, minutes));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function minutesOf(time: string | undefined | null): number | null {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h)) return null;
  return h * 60 + (m || 0);
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
