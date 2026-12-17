import type { Discipline, QuickLogSettings } from "./types";
import { withoutSleepCompanion } from "./nav";

export const DEFAULT_QUICK_LOG: QuickLogSettings = { order: [], hidden: [] };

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

export function normalizeQuickLog(value: unknown): QuickLogSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_QUICK_LOG };
  const raw = value as { order?: unknown; hidden?: unknown };
  return { order: stringList(raw.order), hidden: stringList(raw.hidden) };
}

/** Active shortcut candidates. Sleep covers wake up, so wake never gets a second shortcut. */
export function eligibleQuickLogDisciplines(disciplines: Discipline[]): Discipline[] {
  return withoutSleepCompanion(
    disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt)
  );
}

/** Every candidate in its saved order, including hidden ones. New disciplines go last. */
export function allQuickLogItems(disciplines: Discipline[], prefs: QuickLogSettings): Discipline[] {
  const eligible = eligibleQuickLogDisciplines(disciplines);
  const byId = new Map(eligible.map((discipline) => [discipline.id, discipline]));
  const ordered: Discipline[] = [];
  for (const id of prefs.order) {
    const discipline = byId.get(id);
    if (discipline) {
      ordered.push(discipline);
      byId.delete(id);
    }
  }
  return [...ordered, ...byId.values()];
}

export function visibleQuickLogDisciplines(disciplines: Discipline[], prefs: QuickLogSettings): Discipline[] {
  const hidden = new Set(prefs.hidden);
  return allQuickLogItems(disciplines, prefs).filter((discipline) => !hidden.has(discipline.id));
}

export function quickLogSettingsFor(order: string[], hidden: string[]): QuickLogSettings {
  return { order: stringList(order), hidden: stringList(hidden) };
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
