import { addDays } from "date-fns";
import { fromDateKey, minutesFromMidnight, toDateKey, weekKeys } from "./date";
import type { Activity, Discipline, TargetRevision, TargetPeriod } from "./types";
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
  if (unit === "pages") return `${formatNumber(Math.round(value))} ${Math.round(value) === 1 ? "page" : "pages"}`;
  if (unit === "meals") return `${formatNumber(value)} ${value === 1 ? "meal" : "meals"}`;
  return `${formatNumber(value, value % 1 === 0 ? 0 : 1)} ${unit}`;
}

export function targetLabel(target: TargetRevision): string {
  return `${formatAmount(target.amount, target.unit)} / ${target.period === "daily" ? "day" : "week"}`;
}

export function rangeDatesForPeriod(period: TargetPeriod, dateKey: string, weekStartsOn: 0 | 1): string[] {
  return period === "daily" ? [dateKey] : weekKeys(dateKey, weekStartsOn);
}

export function progressForDate(
  discipline: Discipline,
  grouped: Map<string, Activity[]>,
  dateKey: string,
  weekStartsOn: 0 | 1 = 1
): ProgressSummary {
  const target = targetForDate(discipline, dateKey);
  const dates = rangeDatesForPeriod(target.period, dateKey, weekStartsOn);
  let current = 0;
  for (const key of dates) {
    const items = grouped.get(key) ?? [];
    current += sumMeasure(items.filter((item) => item.disciplineId === discipline.id));
  }
  const pct = target.amount > 0 ? Math.min(100, Math.round((current / target.amount) * 100)) : 0;
  return {
    current,
    target: target.amount,
    pct,
    met: current >= target.amount,
    unit: target.unit,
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
  const target = targetForDate(discipline, endKey);
  if (target.period === "weekly") {
    let cursor = endKey;
    let count = 0;
    let checked = 0;
    while (checked < 104) {
      const keys = weekKeys(cursor, weekStartsOn);
      const weekTotal = keys.reduce((sum, key) => {
        const items = grouped.get(key) ?? [];
        return sum + sumMeasure(items.filter((item) => item.disciplineId === discipline.id));
      }, 0);
      const weekTarget = targetForDate(discipline, keys[0]!);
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
  weekStartsOn: 0 | 1 = 1
): ConsistencySummary {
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
        return sum + sumMeasure(items.filter((item) => item.disciplineId === discipline.id));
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
