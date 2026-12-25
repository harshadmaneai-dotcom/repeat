import type { Discipline, QuickLogGroup, QuickLogSettings } from "./types";
import { withoutSleepCompanion } from "./nav";

export const DEFAULT_QUICK_LOG: QuickLogSettings = { daily: [], track: [], hidden: [] };

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !item || seen.has(item)) continue;
    seen.add(item);
    list.push(item);
  }
  return list;
}

/**
 * Accepts the older flat { order, hidden } shape too. Existing shortcuts stay in
 * Daily Targets, so upgrading never hides or moves them unexpectedly.
 */
export function normalizeQuickLog(value: unknown): QuickLogSettings {
  if (!value || typeof value !== "object") return { daily: [], track: [], hidden: [] };
  const raw = value as { daily?: unknown; track?: unknown; order?: unknown; hidden?: unknown };
  const track = stringList(raw.track);
  const trackSet = new Set(track);
  const legacyDaily = raw.daily !== undefined ? stringList(raw.daily) : stringList(raw.order);
  const daily = legacyDaily.filter((id) => !trackSet.has(id));
  return { daily, track, hidden: stringList(raw.hidden) };
}

/** Active shortcut candidates. Sleep covers wake up, so wake never gets a second shortcut. */
export function eligibleQuickLogDisciplines(disciplines: Discipline[]): Discipline[] {
  return withoutSleepCompanion(
    disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt)
  );
}

function flatten(groups: { daily: string[]; track: string[] }): string[] {
  return [...groups.daily, ...groups.track];
}

/**
 * Every candidate in its saved order, including hidden ones. New disciplines go
 * last in Daily Targets.
 */
export function allQuickLogItems(disciplines: Discipline[], prefs: QuickLogSettings): Discipline[] {
  const eligible = eligibleQuickLogDisciplines(disciplines);
  const byId = new Map(eligible.map((discipline) => [discipline.id, discipline]));
  const ordered: Discipline[] = [];
  for (const id of flatten(prefs)) {
    const discipline = byId.get(id);
    if (discipline) {
      ordered.push(discipline);
      byId.delete(id);
    }
  }
  return [...ordered, ...byId.values()];
}

/** All candidates split by group, including hidden items. */
export function allQuickLogGroups(
  disciplines: Discipline[],
  prefs: QuickLogSettings
): Record<QuickLogGroup, Discipline[]> {
  const eligible = eligibleQuickLogDisciplines(disciplines);
  const byId = new Map(eligible.map((discipline) => [discipline.id, discipline]));
  const daily: Discipline[] = [];
  const track: Discipline[] = [];
  for (const id of prefs.daily) {
    const discipline = byId.get(id);
    if (discipline) {
      daily.push(discipline);
      byId.delete(id);
    }
  }
  for (const id of prefs.track) {
    const discipline = byId.get(id);
    if (discipline) {
      track.push(discipline);
      byId.delete(id);
    }
  }
  // New eligible disciplines join Daily Targets at the end.
  daily.push(...byId.values());
  return { daily, track };
}

export function visibleQuickLogDisciplines(disciplines: Discipline[], prefs: QuickLogSettings): Discipline[] {
  const hidden = new Set(prefs.hidden);
  return allQuickLogItems(disciplines, prefs).filter((discipline) => !hidden.has(discipline.id));
}

/** Visible shortcuts for each Quick Log group, in their saved order. */
export function visibleQuickLogGroups(
  disciplines: Discipline[],
  prefs: QuickLogSettings
): Record<QuickLogGroup, Discipline[]> {
  const hidden = new Set(prefs.hidden);
  const groups = allQuickLogGroups(disciplines, prefs);
  return {
    daily: groups.daily.filter((discipline) => !hidden.has(discipline.id)),
    track: groups.track.filter((discipline) => !hidden.has(discipline.id))
  };
}

export function quickLogGroupOf(prefs: QuickLogSettings, id: string): QuickLogGroup {
  return prefs.track.includes(id) ? "track" : "daily";
}

/** IDs placed in Just Track. These stay out of daily goal totals. */
export function justTrackIds(prefs: QuickLogSettings): Set<string> {
  return new Set(prefs.track);
}

export function isJustTrackDiscipline(prefs: QuickLogSettings, id: string): boolean {
  return prefs.track.includes(id);
}

/** Disciplines that count toward daily goals. Just Track items are left out. */
export function dailyTargetDisciplines<T extends { id: string }>(list: T[], prefs: QuickLogSettings): T[] {
  const track = justTrackIds(prefs);
  return list.filter((item) => !track.has(item.id));
}

export function quickLogSettingsFor(daily: string[], track: string[], hidden: string[]): QuickLogSettings {
  const cleanTrack = stringList(track);
  const trackSet = new Set(cleanTrack);
  return {
    daily: stringList(daily).filter((id) => !trackSet.has(id)),
    track: cleanTrack,
    hidden: stringList(hidden)
  };
}

export function moveQuickLogItem(ids: string[], id: string, direction: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export function reorderQuickLogItems(ids: string[], id: string, targetId: string): string[] {
  const from = ids.indexOf(id);
  const to = ids.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = ids.filter((item) => item !== id);
  next.splice(to, 0, id);
  return next;
}
