import { db, SCHEMA_VERSION } from "./db";
import { nowIso } from "./date";
import { ValidationError } from "./validation";
import type { Activity, Book, Chapter, Discipline, DisciplineFolder, SettingRow, WaterPreset } from "./types";

export interface BackupPayload {
  app: "repeat";
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  data: {
    disciplineFolders: DisciplineFolder[];
    disciplines: Discipline[];
    activities: Activity[];
    waterPresets: WaterPreset[];
    books: Book[];
    chapters: Chapter[];
    settings: SettingRow[];
  };
}

export async function buildBackup(): Promise<BackupPayload> {
  const [disciplineFolders, disciplines, activities, waterPresets, books, chapters, settings] = await Promise.all([
    db.disciplineFolders.toArray(),
    db.disciplines.toArray(),
    db.activities.toArray(),
    db.waterPresets.toArray(),
    db.books.toArray(),
    db.chapters.toArray(),
    db.settings.toArray()
  ]);
  return {
    app: "repeat",
    schemaVersion: SCHEMA_VERSION,
    appVersion: __APP_VERSION__,
    exportedAt: nowIso(),
    data: { disciplineFolders, disciplines, activities, waterPresets, books, chapters, settings }
  };
}

export function backupFileName(): string {
  const stamp = nowIso().slice(0, 19).replace(/[:T]/g, "-");
  return `repeat-backup-${stamp}.json`;
}

export async function downloadBackup(): Promise<void> {
  const payload = await buildBackup();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = backupFileName();
  link.click();
  URL.revokeObjectURL(url);
  await db.settings.put({ key: "lastBackupAt", value: nowIso() });
}

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function downloadCsv(): Promise<void> {
  const [activities, disciplines] = await Promise.all([db.activities.orderBy("occurredAt").toArray(), db.disciplines.toArray()]);
  const names = new Map(disciplines.map((discipline) => [discipline.id, discipline.name]));
  const header = ["id", "discipline", "date", "occurred_at", "ended_at", "duration_sec", "value", "unit", "meal_type", "pages_read", "note", "created_at", "updated_at"];
  const rows = activities.map((activity) => [
    activity.id,
    names.get(activity.disciplineId) ?? activity.disciplineId,
    activity.localDate,
    activity.occurredAt,
    activity.endedAt,
    activity.durationSec,
    activity.value,
    activity.unit,
    activity.mealType,
    activity.pagesRead,
    activity.note,
    activity.createdAt,
    activity.updatedAt
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `repeat-activities-${nowIso().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateBackup(raw: unknown): BackupPayload {
  if (!isRecord(raw) || raw.app !== "repeat" || !isRecord(raw.data)) {
    throw new ValidationError("This file is not a Kivo backup.");
  }
  const data = raw.data;
  for (const key of ["disciplines", "activities", "waterPresets", "books", "chapters", "settings"] as const) {
    if (!Array.isArray(data[key])) throw new ValidationError(`The backup is missing its ${key}.`);
  }
  const disciplines = data.disciplines as Discipline[];
  for (const discipline of disciplines) {
    if (!discipline?.id || !discipline.name || !Array.isArray(discipline.targetHistory)) {
      throw new ValidationError("The backup contains an invalid discipline.");
    }
  }
  const activities = data.activities as Activity[];
  for (const activity of activities) {
    if (!activity?.id || !activity.disciplineId || !activity.localDate || !activity.occurredAt) {
      throw new ValidationError("The backup contains an invalid activity.");
    }
  }
  // Backups made before folders existed have no folder list and still import.
  if (data.disciplineFolders !== undefined && !Array.isArray(data.disciplineFolders)) {
    throw new ValidationError("The backup contains an invalid folder list.");
  }
  return raw as unknown as BackupPayload;
}

export async function importBackup(file: File, mode: "merge" | "replace"): Promise<{ disciplines: number; activities: number }> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ValidationError("That file is not valid JSON.");
  }
  const backup = validateBackup(parsed);
  const folders = Array.isArray(backup.data.disciplineFolders) ? backup.data.disciplineFolders : [];
  const tables = [db.disciplineFolders, db.disciplines, db.activities, db.waterPresets, db.books, db.chapters, db.settings, db.activeTimers, db.activeSleep];
  await db.transaction("rw", tables, async () => {
    if (mode === "replace") {
      await Promise.all([db.disciplineFolders.clear(), db.disciplines.clear(), db.activities.clear(), db.waterPresets.clear(), db.books.clear(), db.chapters.clear(), db.settings.clear(), db.activeTimers.clear(), db.activeSleep.clear()]);
    }
    await db.disciplineFolders.bulkPut(folders);
    await db.disciplines.bulkPut(backup.data.disciplines);
    await db.activities.bulkPut(backup.data.activities);
    await db.waterPresets.bulkPut(backup.data.waterPresets);
    await db.books.bulkPut(backup.data.books);
    await db.chapters.bulkPut(backup.data.chapters);
    await db.settings.bulkPut(backup.data.settings);
    if (mode === "replace") {
      await db.settings.put({ key: "schemaVersion", value: SCHEMA_VERSION });
    }
  });
  return { disciplines: backup.data.disciplines.length, activities: backup.data.activities.length };
}
