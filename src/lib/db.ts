import Dexie, { type Table } from "dexie";
import { isoToLocalDate } from "./date";
import type {
  ActiveSleep,
  ActiveTimer,
  Activity,
  Book,
  Chapter,
  Discipline,
  DisciplineFolder,
  SettingRow,
  Tombstone,
  WaterPreset
} from "./types";

const BUILT_AT = "2026-01-01T00:00:00.000Z";
const DEFAULT_FROM = "1970-01-01";
const USER_KEY = "repeat.activeUser";

/**
 * Every account gets its own IndexedDB database, so signing in as a different
 * person on the same device can never expose someone else's history.
 */
export function storedUserKey(): string | null {
  try {
    return localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

export function setStoredUserKey(userKey: string | null): void {
  try {
    if (userKey) localStorage.setItem(USER_KEY, userKey);
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* storage can be blocked; the app still runs for this session */
  }
}

export function databaseName(userKey: string | null = storedUserKey()): string {
  const clean = userKey ? userKey.replace(/[^a-zA-Z0-9-]/g, "") : "";
  return clean ? `repeat-db-${clean}` : "repeat-db";
}

function builtin(
  id: string,
  name: string,
  description: string,
  icon: string,
  color: string,
  tracking: Discipline["tracking"],
  unit: string,
  amount: number,
  period: "daily" | "weekly",
  sortOrder: number,
  daysPerWeek: number | null = null
): Discipline {
  return {
    id,
    name,
    description,
    icon,
    color,
    tracking,
    kind: "builtin",
    folderId: null,
    unit,
    targetHistory: [{ effectiveFrom: DEFAULT_FROM, amount, period, unit, daysPerWeek }],
    enabled: true,
    sortOrder,
    createdAt: BUILT_AT,
    updatedAt: BUILT_AT,
    archivedAt: null
  };
}

export const SEED_DISCIPLINES: Discipline[] = [
  builtin("water", "Water", "Sip steadily through the day.", "droplets", "#2ee6b6", "numeric", "ml", 2500, "daily", 10),
  builtin("wake", "Wake up", "The moment you actually got out of bed.", "sunrise", "#f2b544", "moment", "log", 1, "daily", 12),
  builtin("sleep", "Sleep", "The moment you actually went to bed.", "moon", "#8b8cf7", "moment", "log", 1, "daily", 14),
  builtin("meals", "Meals", "Breakfast, lunch, dinner, snacks.", "utensils", "#f2b544", "event", "meals", 3, "daily", 20),
  builtin("meditation", "Meditation", "A few quiet minutes, repeated.", "flower-2", "#a78bfa", "timer", "min", 10, "daily", 30),
  builtin("reading", "Reading", "Pages add up faster than you think.", "book-open", "#4d8df7", "numeric", "pages", 20, "daily", 40),
  builtin("exercise", "Exercise", "Movement, any kind, across the week.", "dumbbell", "#f26f4a", "duration", "min", 150, "weekly", 50, 3)
];

export const SEED_PRESETS: WaterPreset[] = [
  { id: "cup-small", label: "Small glass", amountMl: 150, sortOrder: 10, createdAt: BUILT_AT },
  { id: "cup-regular", label: "Regular glass", amountMl: 250, sortOrder: 20, createdAt: BUILT_AT },
  { id: "cup-large", label: "Large glass", amountMl: 500, sortOrder: 30, createdAt: BUILT_AT }
];

async function seedDatabase(database: RepeatDatabase) {
  await database.disciplines.bulkAdd(SEED_DISCIPLINES);
  await database.waterPresets.bulkAdd(SEED_PRESETS);
  await database.settings.bulkAdd([
    { key: "weekStart", value: "monday" },
    { key: "schemaVersion", value: 1 },
    { key: "lastBackupAt", value: null }
  ]);
}

export class RepeatDatabase extends Dexie {
  disciplines!: Table<Discipline, string>;
  disciplineFolders!: Table<DisciplineFolder, string>;
  activities!: Table<Activity, string>;
  waterPresets!: Table<WaterPreset, string>;
  books!: Table<Book, string>;
  chapters!: Table<Chapter, string>;
  activeTimers!: Table<ActiveTimer, string>;
  activeSleep!: Table<ActiveSleep, string>;
  settings!: Table<SettingRow, string>;
  tombstones!: Table<Tombstone, string>;

  constructor(name = databaseName()) {
    super(name);
    this.version(1).stores({
      disciplines: "id, enabled, sortOrder, kind, archivedAt",
      activities: "id, disciplineId, localDate, occurredAt, bookId, [disciplineId+localDate], [localDate+occurredAt]",
      waterPresets: "id, sortOrder",
      books: "id, status, updatedAt",
      chapters: "id, bookId",
      activeTimers: "id",
      settings: "key"
    });
    this.version(2).stores({
      disciplines: "id, enabled, sortOrder, kind, archivedAt",
      activities: "id, disciplineId, localDate, occurredAt, bookId, [disciplineId+localDate], [localDate+occurredAt]",
      waterPresets: "id, sortOrder",
      books: "id, status, updatedAt",
      chapters: "id, bookId",
      activeTimers: "id",
      settings: "key",
      tombstones: "id, table, deletedAt"
    });
    // Wake up / Sleep arrived after the first release, so existing accounts get them too.
    this.version(3)
      .stores({
        disciplines: "id, enabled, sortOrder, kind, archivedAt",
        activities: "id, disciplineId, localDate, occurredAt, bookId, [disciplineId+localDate], [localDate+occurredAt]",
        waterPresets: "id, sortOrder",
        books: "id, status, updatedAt",
        chapters: "id, bookId",
        activeTimers: "id",
        settings: "key",
        tombstones: "id, table, deletedAt"
      })
      .upgrade(async (transaction) => {
        const table = transaction.table("disciplines");
        for (const seed of SEED_DISCIPLINES) {
          const existing = await table.get(seed.id);
          if (!existing) await table.add(seed);
        }
      });
    // Folders group existing disciplines by reference. Logs and targets stay on the discipline.
    this.version(4).stores({
      disciplines: "id, enabled, sortOrder, kind, archivedAt, folderId",
      disciplineFolders: "id, sortOrder",
      activities: "id, disciplineId, localDate, occurredAt, bookId, [disciplineId+localDate], [localDate+occurredAt]",
      waterPresets: "id, sortOrder",
      books: "id, status, updatedAt",
      chapters: "id, bookId",
      activeTimers: "id",
      settings: "key",
      tombstones: "id, table, deletedAt"
    });
    // A tracked bedtime lives only on this device, like a running timer.
    this.version(5).stores({
      disciplines: "id, enabled, sortOrder, kind, archivedAt, folderId",
      disciplineFolders: "id, sortOrder",
      activities: "id, disciplineId, localDate, occurredAt, bookId, [disciplineId+localDate], [localDate+occurredAt]",
      waterPresets: "id, sortOrder",
      books: "id, status, updatedAt",
      chapters: "id, bookId",
      activeTimers: "id",
      activeSleep: "id",
      settings: "key",
      tombstones: "id, table, deletedAt"
    });
    // Completed sleep sessions count on the wake-up date. Repair older tracked rows once.
    this.version(6)
      .stores({
        disciplines: "id, enabled, sortOrder, kind, archivedAt, folderId",
        disciplineFolders: "id, sortOrder",
        activities: "id, disciplineId, localDate, occurredAt, bookId, [disciplineId+localDate], [localDate+occurredAt]",
        waterPresets: "id, sortOrder",
        books: "id, status, updatedAt",
        chapters: "id, bookId",
        activeTimers: "id",
        activeSleep: "id",
        settings: "key",
        tombstones: "id, table, deletedAt"
      })
      .upgrade(async (transaction) => {
        const table = transaction.table("activities");
        const rows = await table.filter((row) => row.disciplineId === "sleep" && Boolean(row.endedAt) && Number(row.durationSec) > 0).toArray();
        for (const row of rows) {
          const nextDate = isoToLocalDate(row.endedAt);
          if (row.localDate !== nextDate) await table.update(row.id, { localDate: nextDate });
        }
      });
    this.on("populate", () => seedDatabase(this));
  }
}

export const db = new RepeatDatabase();

/** Settings carry no timestamp of their own, so every write is stamped for sync ordering. */
export async function stampSetting(key: string, at = new Date().toISOString()): Promise<void> {
  await db.settings.put({ key: `stamp:${key}`, value: at });
}

/** Deletions are recorded so the next sync can remove the same row in the cloud. */
export async function recordTombstone(table: string, rowId: string, deletedAt = new Date().toISOString()): Promise<void> {
  await db.tombstones.put({ id: `${table}:${rowId}`, table, rowId, deletedAt });
}

export const DB_VERSION = 6;
export const SCHEMA_VERSION = 2;
