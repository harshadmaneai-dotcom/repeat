import {
  addDays,
  differenceInMinutes,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays
} from "date-fns";

export const DATE_KEY_FORMAT = "yyyy-MM-dd";

export function toDateKey(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  return format(date, DATE_KEY_FORMAT);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12, 0, 0, 0);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function isoToLocalDate(value: string | Date): string {
  return toDateKey(value instanceof Date ? value : new Date(value));
}

export function formatTime(iso: string | Date): string {
  return format(iso instanceof Date ? iso : new Date(iso), "h:mm a");
}

export function formatTimeShort(iso: string | Date): string {
  return format(iso instanceof Date ? iso : new Date(iso), "HH:mm");
}

/** The app shows every date as DD MMM YYYY, for example "11 Dec 2026". */
export function formatDate(key: string): string {
  return format(fromDateKey(key), "d MMM yyyy");
}

/** "11 Dec 2026 · 5:24 PM" for a moment in time. */
export function formatDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${format(date, "d MMM yyyy")} · ${format(date, "h:mm a")}`;
}

/** "11 Dec" — day and month only, for chips and week columns. */
export function formatDayMonth(key: string): string {
  return format(fromDateKey(key), "d MMM");
}

/** "Thu 11" — short weekday and day number. */
export function formatWeekdayDay(key: string): string {
  return format(fromDateKey(key), "EEE d");
}

/** Short weekday label for a day strip: Mon, Tue, Wed… */
export function weekdayShort(key: string): string {
  return format(fromDateKey(key), "EEE");
}

export function weekdayLong(key: string): string {
  return format(fromDateKey(key), "EEEE");
}

export function formatDayHeading(key: string): string {
  return `${format(fromDateKey(key), "EEEE")}, ${formatDate(key)}`;
}

export function formatShortDate(key: string): string {
  return formatDate(key);
}

export function formatMonthHeading(date: Date): string {
  return format(date, "MMMM yyyy");
}

export function formatMonthShort(date: Date): string {
  return format(date, "MMM");
}

export function weekStartDate(date: Date, weekStartsOn: 0 | 1 = 1): Date {
  return startOfWeek(date, { weekStartsOn });
}

export function weekKeys(dateKey: string, weekStartsOn: 0 | 1 = 1): string[] {
  const start = weekStartDate(fromDateKey(dateKey), weekStartsOn);
  return Array.from({ length: 7 }, (_, index) => toDateKey(addDays(start, index)));
}

export function weekRangeLabel(key: string, weekStartsOn: 0 | 1 = 1): string {
  const keys = weekKeys(key, weekStartsOn);
  return `${formatDate(keys[0]!)} – ${formatDate(keys[6]!)}`;
}

export function weekEndKey(key: string, weekStartsOn: 0 | 1 = 1): string {
  return weekKeys(key, weekStartsOn)[6]!;
}

export function monthGrid(date: Date, weekStartsOn: 0 | 1 = 1): { key: string; inMonth: boolean; isToday: boolean }[] {
  const start = startOfWeek(startOfMonth(date), { weekStartsOn });
  const end = endOfWeek(endOfMonth(date), { weekStartsOn });
  const days: { key: string; inMonth: boolean; isToday: boolean }[] = [];
  const today = new Date();
  let cursor = start;
  while (cursor <= end) {
    days.push({
      key: toDateKey(cursor),
      inMonth: cursor.getMonth() === date.getMonth(),
      isToday: isSameDay(cursor, today)
    });
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function rangeKeys(fromKey: string, toKey: string): string[] {
  const keys: string[] = [];
  let cursor = fromDateKey(fromKey);
  const end = fromDateKey(toKey);
  while (cursor <= end) {
    keys.push(toDateKey(cursor));
    cursor = addDays(cursor, 1);
  }
  return keys;
}

export function lastNDays(n: number, endKey = todayKey()): string[] {
  return rangeKeys(toDateKey(subDays(fromDateKey(endKey), n - 1)), endKey);
}

export function formatMinutes(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

export function formatSeconds(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatClockDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

export function gapBetween(previousIso: string, currentIso: string): string | null {
  const minutes = differenceInMinutes(new Date(currentIso), new Date(previousIso));
  if (minutes < 45) return null;
  return formatMinutes(minutes);
}

export function minutesFromMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function averageTimeLabel(minutesValues: number[]): string {
  if (!minutesValues.length) return "—";
  const avg = minutesValues.reduce((sum, value) => sum + value, 0) / minutesValues.length;
  const hours = Math.floor(avg / 60);
  const minutes = Math.round(avg % 60);
  const date = new Date(2000, 0, 1, hours, minutes);
  return format(date, "h:mm a");
}

export function isoForDateTimeInput(localDate: string, time: string): string {
  const [year, month, day] = localDate.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, hours ?? 0, minutes ?? 0, 0, 0).toISOString();
}

export function timeInputValue(iso: string): string {
  return formatTimeShort(new Date(iso));
}

export function dateTimeInputValue(iso: string): string {
  return format(new Date(iso), "yyyy-MM-dd'T'HH:mm");
}

export function parseDateTimeInput(value: string): string {
  return new Date(value).toISOString();
}

export function nowDateTimeValue(): string {
  return dateTimeInputValue(new Date().toISOString());
}

/** "Today · 9:05 AM" style label for a datetime-local value. */
export function describeDateTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Set a date and time";
  return `${relativeDayLabel(toDateKey(date))} · ${formatTime(date)}`;
}

/** True when the chosen moment is today, so copy can say "today" instead of a date. */
export function isTodayValue(value: string): boolean {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && toDateKey(date) === todayKey();
}

export function relativeDayLabel(key: string): string {
  const today = todayKey();
  const yesterday = toDateKey(subDays(fromDateKey(today), 1));
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return formatShortDate(key);
}

export function daysWithActivity(keys: string[], activityDates: Set<string>): number {
  return keys.filter((key) => activityDates.has(key)).length;
}

export function parseLocalDateSafe(key: string): Date {
  const parsed = parseISO(key);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}
