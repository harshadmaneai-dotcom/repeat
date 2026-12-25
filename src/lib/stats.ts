import { addDays } from "date-fns";
import { fromDateKey, isoToLocalDate, minutesFromMidnight, toDateKey, todayKey, weekKeys } from "./date";
import type { Activity, Discipline, DisciplineMode, TargetRevision, TargetPeriod } from "./types";
import { formatNumber } from "./utils";

export interface ProgressSummary {
  current: number;
  target: number;
  pct: number;
  met: boolean;
  unit: string;
  period: TargetPeriod;
  targetLabel: string;
}

export interface StreakSummary {
  count: number;
  unit: "day" | "week";
}

export interface ConsistencySummary {
  met: number;
  total: number;
  pct: number;
}

export function groupByDate(activities: Activity[]): Map<string, Activity[]> {
  const map = new Map<string, Activity[]>();
  for (const activity of activities) {
    const list = map.get(activity.localDate);
    if (list) list.push(activity);
    else map.set(activity.localDate, [activity]);
  }
  for (const list of map.values()) list.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  return map;
}

export function disciplineMode(discipline: Discipline): DisciplineMode {
  if (discipline.mode === "quit") return "quit";
  return discipline.targetHistory.some((revision) => revision.mode === "quit") ? "quit" : "build";
}

export function isQuitDiscipline(discipline: Discipline): boolean {
  return disciplineMode(discipline) === "quit";
}

/** Local date the quit habit began. Days before it do not count. */
export function quitStartKey(discipline: Discipline): string {
  if (discipline.startedOn) return discipline.startedOn;
  const revision = discipline.targetHistory.find((item) => item.mode === "quit");
  if (revision) return revision.effectiveFrom;
  const created = new Date(discipline.createdAt);
  return Number.isNaN(created.getTime()) ? todayKey() : isoToLocalDate(created);
}

/** "Quit coffee" becomes "coffee" for progress and action labels. */
export function quitHabitName(discipline: Discipline): string {
  const name = discipline.name.replace(/^quit\s+/i, "").trim() || discipline.name;
  return name.charAt(0).toLowerCase() + name.slice(1);
}

export function quitRunLabel(count: number, habit: string): string {
  return `${count} ${count === 1 ? "day" : "days"} without ${habit}`;
}

export function quitActionLabel(discipline: Discipline): string {
  return `Log ${quitHabitName(discipline)}`;
}

export type QuitDayStatus = "before" | "future" | "in_progress" | "logged" | "success";

export interface QuitStats {
  streak: number;
  bestStreak: number;
  cleanDays: number;
  slips: number;
  cleanPct: number;
  todayStatus: QuitDayStatus;
  startKey: string;
}

/**
 * A quit day is clean when no log exists. Finished clean days count as success;
 * today stays in progress until a log arrives or the local day ends.
 */
export function quitDayStatus(
  discipline: Discipline,
  grouped: Map<string, Activity[]>,
  dateKey: string,
  today = todayKey()
): QuitDayStatus {
  const start = quitStartKey(discipline);
  if (dateKey > today) return "future";
  const logged = (grouped.get(dateKey) ?? []).some((item) => item.disciplineId === discipline.id);
  // A log on a date before tracking began still shows as a slip. Other earlier days stay blank.
  if (dateKey < start) return logged ? "logged" : "before";
  if (dateKey === today) return logged ? "logged" : "in_progress";
  return logged ? "logged" : "success";
}

export function quitStats(
  discipline: Discipline,
  grouped: Map<string, Activity[]>,
  today = todayKey()
): QuitStats {
  const startKey = quitStartKey(discipline);
  const limit = toDateKey(addDays(fromDateKey(today), -4000));
  let cursor = startKey < limit ? limit : startKey;
  let run = 0;
  let bestStreak = 0;
  let cleanDays = 0;
  let slips = 0;
  let guard = 0;
  while (cursor <= today && guard < 4001) {
    const status = quitDayStatus(discipline, grouped, cursor, today);
    if (status === "success") {
      cleanDays += 1;
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (status === "logged") {
      slips += 1;
      run = 0;
    }
    cursor = toDateKey(addDays(fromDateKey(cursor), 1));
    guard += 1;
  }
  const finished = cleanDays + slips;
  return {
    streak: run,
    bestStreak,
    cleanDays,
    slips,
    cleanPct: finished ? Math.round((cleanDays / finished) * 100) : 0,
    todayStatus: quitDayStatus(discipline, grouped, today, today),
    startKey
  };
}

export function targetForDate(discipline: Discipline, dateKey: string): TargetRevision {
  const sorted = [...discipline.targetHistory].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  let current = sorted[0];
  for (const revision of sorted) {
    if (revision.effectiveFrom <= dateKey) current = revision;
  }
  return (
    current ?? {
      effectiveFrom: "1970-01-01",
      amount: 1,
      period: "daily",
      unit: discipline.unit,
      daysPerWeek: null
    }
  );
}

export function measureOf(activity: Activity): number {
  if (activity.tracking === "event") return activity.value ?? 1;
  if (activity.tracking === "moment") return 1;
  if (activity.tracking === "timer" || activity.tracking === "duration") {
    if (activity.durationSec != null) return activity.durationSec / 60;
    return activity.value ?? 0;
  }
  if (activity.tracking === "numeric") return activity.value ?? 0;
  return activity.value ?? 1;
}

export function sumMeasure(activities: Activity[]): number {
  return activities.reduce((sum, activity) => sum + measureOf(activity), 0);
}

export function formatAmount(value: number, unit: string): string {
  if (unit === "ml") {
    if (value < 1000) return `${formatNumber(Math.round(value))} ml`;
    const litres = value / 1000;
    return `${formatNumber(litres, litres % 1 === 0 ? 0 : 2)} L`;
  }
  if (unit === "min") {
    const rounded = Math.round(value);
    if (rounded < 60) return `${rounded} min`;
    const hours = Math.floor(rounded / 60);
    const rest = rounded % 60;
    return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
  }
  if (unit === "sessions") return `${formatNumber(value)} ${value === 1 ? "session" : "sessions"}`;
  if (unit === "pages") return `${formatNumber(Math.round(value))} ${Math.round(value) === 1 ? "page" : "pages"}`;
  if (unit === "meals") return `${formatNumber(value)} ${value === 1 ? "meal" : "meals"}`;
  return `${formatNumber(value, value % 1 === 0 ? 0 : 1)} ${unit}`;
}

export function targetLabel(target: TargetRevision): string {
  // One-off moments (wake up, go to bed) read better as a sentence than "1 log / day".
  if (target.unit === "log") return target.period === "daily" ? "Once a day" : "Once a week";
  if (target.countSessions) {
    return `${formatAmount(target.amount, "sessions")} / ${target.period === "daily" ? "day" : "week"}`;
  }
  return `${formatAmount(target.amount, target.unit)} / ${target.period === "daily" ? "day" : "week"}`;
}

/** Session targets count entries; amount targets sum the tracked measure. */
function totalForTarget(items: Activity[], target: TargetRevision): number {
  if (target.countSessions) return items.length;
  return sumMeasure(items);
}

export function rangeDatesForPeriod(period: TargetPeriod, dateKey: string, weekStartsOn: 0 | 1): string[] {
  return period === "daily" ? [dateKey] : weekKeys(dateKey, weekStartsOn);
}

export function progressForDate(
  discipline: Discipline,
  grouped: Map<string, Activity[]>,
  dateKey: string,
  weekStartsOn: 0 | 1 = 1,
  today = todayKey()
): ProgressSummary {
  if (isQuitDiscipline(discipline)) {
    const status = quitDayStatus(discipline, grouped, dateKey, today);
    const clean = status === "success";
    return {
      current: clean ? 1 : 0,
      target: 1,
      pct: clean ? 100 : 0,
      met: clean,
      unit: "day",
      period: "daily",
      targetLabel: `Day without ${quitHabitName(discipline)}`
    };
  }
  const target = targetForDate(discipline, dateKey);
  const dates = rangeDatesForPeriod(target.period, dateKey, weekStartsOn);
  let current = 0;
  for (const key of dates) {
    const items = grouped.get(key) ?? [];
    current += totalForTarget(items.filter((item) => item.disciplineId === discipline.id), target);
  }
  const pct = target.amount > 0 ? Math.min(100, Math.round((current / target.amount) * 100)) : 0;
  return {
    current,
    target: target.amount,
    pct,
    met: current >= target.amount,
    unit: target.countSessions ? "sessions" : target.unit,
    period: target.period,
    targetLabel: targetLabel(target)
  };
}

export function streakFor(
  discipline: Discipline,
  grouped: Map<string, Activity[]>,
  endKey: string,
  weekStartsOn: 0 | 1 = 1
): StreakSummary {
  if (isQuitDiscipline(discipline)) {
    return { count: quitStats(discipline, grouped, endKey).streak, unit: "day" };
  }
  const target = targetForDate(discipline, endKey);
  if (target.period === "weekly") {
    let cursor = endKey;
    let count = 0;
    let checked = 0;
    while (checked < 104) {
      const keys = weekKeys(cursor, weekStartsOn);
      const weekTarget = targetForDate(discipline, keys[0]!);
      const weekTotal = keys.reduce((sum, key) => {
        const items = grouped.get(key) ?? [];
        return sum + totalForTarget(items.filter((item) => item.disciplineId === discipline.id), weekTarget);
      }, 0);
      if (weekTotal >= weekTarget.amount) count += 1;
      else if (checked > 0) break;
      checked += 1;
      cursor = toDateKey(addDays(fromDateKey(keys[0]!), -7));
    }
    return { count, unit: "week" };
  }

  let cursor = endKey;
  if (!progressForDate(discipline, grouped, cursor, weekStartsOn).met) {
    cursor = toDateKey(addDays(fromDateKey(cursor), -1));
  }
  let count = 0;
  for (let index = 0; index < 730; index += 1) {
    if (!progressForDate(discipline, grouped, cursor, weekStartsOn).met) break;
    count += 1;
    cursor = toDateKey(addDays(fromDateKey(cursor), -1));
  }
  return { count, unit: "day" };
}

export function consistencyForRange(
  discipline: Discipline,
  grouped: Map<string, Activity[]>,
  fromKey: string,
  toKey: string,
  weekStartsOn: 0 | 1 = 1,
  today = todayKey()
): ConsistencySummary {
  if (isQuitDiscipline(discipline)) {
    const start = quitStartKey(discipline);
    let cursor = fromKey < start ? start : fromKey;
    const end = toKey > today ? today : toKey;
    let met = 0;
    let total = 0;
    while (cursor <= end) {
      const status = quitDayStatus(discipline, grouped, cursor, today);
      if (status === "success") {
        met += 1;
        total += 1;
      } else if (status === "logged") {
        total += 1;
      }
      cursor = toDateKey(addDays(fromDateKey(cursor), 1));
    }
    return { met, total, pct: total ? Math.round((met / total) * 100) : 0 };
  }
  const target = targetForDate(discipline, toKey);
  if (target.period === "weekly") {
    const weeks = new Set<string>();
    let cursor = fromKey;
    while (cursor <= toKey) {
      weeks.add(weekKeys(cursor, weekStartsOn)[0]!);
      cursor = toDateKey(addDays(fromDateKey(cursor), 1));
    }
    let met = 0;
    for (const weekStart of weeks) {
      const keys = weekKeys(weekStart, weekStartsOn);
      const weekTarget = targetForDate(discipline, weekStart);
      const total = keys.reduce((sum, key) => {
        const items = grouped.get(key) ?? [];
        return sum + totalForTarget(items.filter((item) => item.disciplineId === discipline.id), weekTarget);
      }, 0);
      if (total >= weekTarget.amount) met += 1;
    }
    const total = weeks.size;
    return { met, total, pct: total ? Math.round((met / total) * 100) : 0 };
  }

  let met = 0;
  let total = 0;
  let cursor = fromKey;
  while (cursor <= toKey) {
    total += 1;
    if (progressForDate(discipline, grouped, cursor, weekStartsOn).met) met += 1;
    cursor = toDateKey(addDays(fromDateKey(cursor), 1));
  }
  return { met, total, pct: total ? Math.round((met / total) * 100) : 0 };
}

function averageClock(minutesValues: number[]): string {
  if (!minutesValues.length) return "—";
  const avg = minutesValues.reduce((sum, value) => sum + value, 0) / minutesValues.length;
  const hours = Math.floor(avg / 60);
  const minutes = Math.round(avg % 60);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function dailySeries(
  activities: Activity[],
  fromKey: string,
  toKey: string,
  disciplineId?: string
): { date: string; value: number }[] {
  const totals = new Map<string, number>();
  for (const activity of activities) {
    if (disciplineId && activity.disciplineId !== disciplineId) continue;
    if (activity.localDate < fromKey || activity.localDate > toKey) continue;
    totals.set(activity.localDate, (totals.get(activity.localDate) ?? 0) + (disciplineId ? measureOf(activity) : 1));
  }
  const series: { date: string; value: number }[] = [];
  let cursor = fromKey;
  while (cursor <= toKey) {
    series.push({ date: cursor, value: totals.get(cursor) ?? 0 });
    cursor = toDateKey(addDays(fromDateKey(cursor), 1));
  }
  return series;
}

export function activityStreak(grouped: Map<string, Activity[]>, endKey: string): number {
  let cursor = endKey;
  if ((grouped.get(cursor) ?? []).length === 0) {
    cursor = toDateKey(addDays(fromDateKey(cursor), -1));
  }
  let count = 0;
  for (let index = 0; index < 730; index += 1) {
    if ((grouped.get(cursor) ?? []).length === 0) break;
    count += 1;
    cursor = toDateKey(addDays(fromDateKey(cursor), -1));
  }
  return count;
}

export interface MealStats {
  total: number;
  byType: Record<string, number>;
  daysWithMeals: number;
  avgPerActiveDay: number;
  avgIntervalMinutes: number | null;
  avgFirst: string;
  avgLast: string;
}

export function mealStats(activities: Activity[]): MealStats {
  const meals = activities.filter((activity) => activity.mealType);
  const byType: Record<string, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  const days = new Map<string, Activity[]>();
  for (const meal of meals) {
    byType[meal.mealType!] = (byType[meal.mealType!] ?? 0) + 1;
    const list = days.get(meal.localDate);
    if (list) list.push(meal);
    else days.set(meal.localDate, [meal]);
  }
  const intervals: number[] = [];
  const firstTimes: number[] = [];
  const lastTimes: number[] = [];
  for (const list of days.values()) {
    list.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    firstTimes.push(minutesFromMidnight(new Date(list[0]!.occurredAt)));
    lastTimes.push(minutesFromMidnight(new Date(list[list.length - 1]!.occurredAt)));
    for (let index = 1; index < list.length; index += 1) {
      const gap = (new Date(list[index]!.occurredAt).getTime() - new Date(list[index - 1]!.occurredAt).getTime()) / 60000;
      if (gap > 0) intervals.push(gap);
    }
  }
  return {
    total: meals.length,
    byType,
    daysWithMeals: days.size,
    avgPerActiveDay: days.size ? meals.length / days.size : 0,
    avgIntervalMinutes: intervals.length ? intervals.reduce((sum, value) => sum + value, 0) / intervals.length : null,
    avgFirst: averageClock(firstTimes),
    avgLast: averageClock(lastTimes)
  };
}

export interface ReadingStats {
  pages: number;
  sessions: number;
  days: number;
  avgPagesPerSession: number;
  avgMinutesPerSession: number | null;
}

export function readingStats(activities: Activity[]): ReadingStats {
  const sessions = activities.filter((activity) => activity.pagesRead != null || activity.bookId);
  const pages = sessions.reduce((sum, activity) => sum + (activity.pagesRead ?? 0), 0);
  const durations = sessions.filter((activity) => activity.durationSec != null).map((activity) => activity.durationSec! / 60);
  return {
    pages,
    sessions: sessions.length,
    days: new Set(sessions.map((activity) => activity.localDate)).size,
    avgPagesPerSession: sessions.length ? pages / sessions.length : 0,
    avgMinutesPerSession: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null
  };
}

export interface WaterStats {
  totalMl: number;
  days: number;
  avgDailyMl: number;
  bestDayMl: number;
  lastMl: number;
}

export function waterStats(activities: Activity[], rangeDays: number): WaterStats {
  const totals = new Map<string, number>();
  for (const activity of activities) {
    totals.set(activity.localDate, (totals.get(activity.localDate) ?? 0) + (activity.value ?? 0));
  }
  const values = [...totals.values()];
  const sorted = activities.slice().sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  return {
    totalMl: values.reduce((sum, value) => sum + value, 0),
    days: totals.size,
    avgDailyMl: rangeDays > 0 ? values.reduce((sum, value) => sum + value, 0) / rangeDays : 0,
    bestDayMl: values.length ? Math.max(...values) : 0,
    lastMl: sorted[0]?.value ?? 0
  };
}

export interface TimerStats {
  totalMinutes: number;
  sessions: number;
  days: number;
  avgMinutes: number;
  longestMinutes: number;
}

export function timerStats(activities: Activity[]): TimerStats {
  const sessions = activities.filter((activity) => activity.durationSec != null || activity.tracking === "timer");
  const minutes = sessions.map((activity) => (activity.durationSec ?? 0) / 60);
  return {
    totalMinutes: minutes.reduce((sum, value) => sum + value, 0),
    sessions: sessions.length,
    days: new Set(sessions.map((activity) => activity.localDate)).size,
    avgMinutes: minutes.length ? minutes.reduce((sum, value) => sum + value, 0) / minutes.length : 0,
    longestMinutes: minutes.length ? Math.max(...minutes) : 0
  };
}

export interface SleepNight {
  date: string;
  bed: string;
  wake: string;
  minutes: number;
}

export interface SleepStats {
  nights: number;
  avgMinutes: number | null;
  shortestMinutes: number | null;
  longestMinutes: number | null;
  avgBedtime: string;
  avgWake: string;
  lastNight: SleepNight | null;
  recent: SleepNight[];
}

/**
 * Pairs each wake-up with the sleep that came before it. A bedtime after midnight
 * belongs to the night that ends the next morning, so pairing follows real order
 * rather than calendar days.
 */
export function buildSleepNights(sleepEvents: Activity[], wakeEvents: Activity[]): SleepNight[] {
  // A tracked bedtime session saves bedtime, wake time and duration in one record.
  const tracked = sleepEvents.filter((activity) => activity.endedAt && (activity.durationSec ?? 0) > 0);
  const nights: SleepNight[] = tracked.map((activity) => ({
    date: toDateKey(new Date(activity.endedAt!)),
    bed: activity.occurredAt,
    wake: activity.endedAt!,
    minutes: (activity.durationSec ?? 0) / 60
  }));
  const trackedIds = new Set(tracked.map((activity) => activity.id));
  const events = [
    ...sleepEvents
      .filter((activity) => !trackedIds.has(activity.id))
      .map((activity) => ({ at: activity.occurredAt, date: activity.localDate, kind: "sleep" as const })),
    ...wakeEvents.map((activity) => ({ at: activity.occurredAt, date: activity.localDate, kind: "wake" as const }))
  ].sort((a, b) => a.at.localeCompare(b.at));

  let bedtime: string | null = null;
  for (const event of events) {
    if (event.kind === "sleep") {
      bedtime = event.at;
      continue;
    }
    if (!bedtime) continue;
    const minutes = (new Date(event.at).getTime() - new Date(bedtime).getTime()) / 60000;
    if (minutes >= 30 && minutes <= 20 * 60) {
      nights.push({ date: event.date, bed: bedtime, wake: event.at, minutes });
    }
    bedtime = null;
  }
  return nights.sort((a, b) => a.wake.localeCompare(b.wake));
}

function clockLabel(minutes: number): string {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const date = new Date(2000, 0, 1, Math.floor(wrapped / 60), wrapped % 60);
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Bedtimes are shifted so an after-midnight bedtime averages with an evening one. */
function averageBedtimeMinutes(values: number[]): number | null {
  if (!values.length) return null;
  const shifted = values.map((value) => (value < 12 * 60 ? value + 1440 : value));
  return shifted.reduce((sum, value) => sum + value, 0) / shifted.length;
}

export function sleepStats(sleepEvents: Activity[], wakeEvents: Activity[], limit = 21): SleepStats {
  const all = buildSleepNights(sleepEvents, wakeEvents);
  const recent = all.slice(-limit).reverse();
  const durations = all.map((night) => night.minutes);
  const average = averageBedtimeMinutes(
    all.map((night) => {
      const date = new Date(night.bed);
      return date.getHours() * 60 + date.getMinutes();
    })
  );
  const wakeAverage = all.length
    ? all.reduce((sum, night) => {
        const date = new Date(night.wake);
        return sum + date.getHours() * 60 + date.getMinutes();
      }, 0) / all.length
    : null;
  return {
    nights: all.length,
    avgMinutes: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null,
    shortestMinutes: durations.length ? Math.min(...durations) : null,
    longestMinutes: durations.length ? Math.max(...durations) : null,
    avgBedtime: average == null ? "—" : clockLabel(average),
    avgWake: wakeAverage == null ? "—" : clockLabel(wakeAverage),
    lastNight: all.length ? all[all.length - 1]! : null,
    recent
  };
}

export interface GeneralStats {
  totalActivities: number;
  activeDays: number;
  targetsMetToday: number;
  activeDisciplines: number;
  streak: number;
  consistencyPct: number;
}

export function generalStats(
  disciplines: Discipline[],
  grouped: Map<string, Activity[]>,
  activities: Activity[],
  fromKey: string,
  toKey: string,
  today: string,
  weekStartsOn: 0 | 1
): GeneralStats {
  const enabled = disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt);
  const metToday = enabled.filter((discipline) => progressForDate(discipline, grouped, today, weekStartsOn).met).length;
  const consistencies = enabled.map((discipline) => consistencyForRange(discipline, grouped, fromKey, toKey, weekStartsOn).pct);
  let activeDays = 0;
  let cursor = fromKey;
  while (cursor <= toKey) {
    if ((grouped.get(cursor) ?? []).length > 0) activeDays += 1;
    cursor = toDateKey(addDays(fromDateKey(cursor), 1));
  }
  return {
    totalActivities: activities.filter((activity) => activity.localDate >= fromKey && activity.localDate <= toKey).length,
    activeDays,
    targetsMetToday: metToday,
    activeDisciplines: enabled.length,
    streak: activityStreak(grouped, today),
    consistencyPct: consistencies.length ? Math.round(consistencies.reduce((sum, value) => sum + value, 0) / consistencies.length) : 0
  };
}
