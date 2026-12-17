import type { Table } from "dexie";
import { db } from "./db";
import { supabase } from "./supabase";
import { getSetting, setSetting } from "./repo";
import type { Activity, Book, Chapter, Discipline, DisciplineFolder, WaterPreset } from "./types";

type Row = Record<string, unknown>;

const CHUNK = 400;
const SKIP_SETTING_PREFIX = "sync.";

export interface SyncResult {
  pulled: number;
  pushed: number;
  deleted: number;
  at: string;
}

export class SyncError extends Error {}

const toIso = (value: unknown): string | null => {
  if (value == null || value === "") return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};
const ms = (value: unknown): number => {
  if (!value) return 0;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? 0 : parsed;
};
const num = (value: unknown): number | null => (value == null ? null : Number(value));
const str = (value: unknown): string | null => (value == null ? null : String(value));

/* ---------- row mapping: local camelCase <-> cloud snake_case ---------- */

function disciplineToRow(row: Discipline): Row {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    color: row.color,
    tracking: row.tracking,
    kind: row.kind,
    folder_id: row.folderId ?? null,
    unit: row.unit,
    target_history: row.targetHistory,
    enabled: row.enabled,
    sort_order: row.sortOrder,
    archived_at: row.archivedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt
  };
}

function disciplineFromRow(row: Row): Discipline {
  const targetHistory = Array.isArray(row.target_history) ? (row.target_history as Discipline["targetHistory"]) : [];
  const quitRevision = targetHistory.find((revision) => revision.mode === "quit");
  return {
    id: String(row.id),
    name: String(row.name ?? "Untitled"),
    description: String(row.description ?? ""),
    icon: String(row.icon ?? "target"),
    color: String(row.color ?? "#7a2ff2"),
    tracking: (row.tracking ?? "numeric") as Discipline["tracking"],
    kind: row.kind === "builtin" ? "builtin" : "custom",
    folderId: str(row.folder_id),
    mode: quitRevision ? "quit" : "build",
    startedOn: quitRevision?.effectiveFrom ?? null,
    unit: String(row.unit ?? ""),
    targetHistory,
    enabled: row.enabled !== false,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
    archivedAt: toIso(row.archived_at)
  };
}

function folderToRow(row: DisciplineFolder): Row {
  return {
    id: row.id,
    name: row.name,
    sort_order: row.sortOrder,
    created_at: row.createdAt,
    updated_at: row.updatedAt
  };
}

function folderFromRow(row: Row): DisciplineFolder {
  return {
    id: String(row.id),
    name: String(row.name ?? "Folder"),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString()
  };
}

function activityToRow(row: Activity): Row {
  return {
    id: row.id,
    discipline_id: row.disciplineId,
    tracking: row.tracking,
    occurred_at: row.occurredAt,
    local_date: row.localDate,
    ended_at: row.endedAt,
    duration_sec: row.durationSec,
    value: row.value,
    unit: row.unit,
    note: row.note,
    meal_type: row.mealType,
    book_id: row.bookId,
    chapter_id: row.chapterId,
    page_start: row.pageStart,
    page_end: row.pageEnd,
    pages_read: row.pagesRead,
    preset_label: row.presetLabel,
    extra: row.extra,
    source: row.source,
    created_at: row.createdAt,
    updated_at: row.updatedAt
  };
}

function activityFromRow(row: Row): Activity {
  return {
    id: String(row.id),
    disciplineId: String(row.discipline_id ?? ""),
    tracking: (row.tracking ?? "numeric") as Activity["tracking"],
    occurredAt: toIso(row.occurred_at) ?? new Date().toISOString(),
    localDate: String(row.local_date ?? ""),
    endedAt: toIso(row.ended_at),
    durationSec: num(row.duration_sec),
    value: num(row.value),
    unit: str(row.unit),
    note: str(row.note),
    mealType: (row.meal_type ?? null) as Activity["mealType"],
    bookId: str(row.book_id),
    chapterId: str(row.chapter_id),
    pageStart: num(row.page_start),
    pageEnd: num(row.page_end),
    pagesRead: num(row.pages_read),
    presetLabel: str(row.preset_label),
    extra: (row.extra ?? null) as Activity["extra"],
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
    source: (row.source ?? "manual") as Activity["source"]
  };
}

function presetToRow(row: WaterPreset): Row {
  return {
    id: row.id,
    label: row.label,
    amount_ml: row.amountMl,
    sort_order: row.sortOrder,
    created_at: row.createdAt,
    updated_at: row.createdAt
  };
}

function presetFromRow(row: Row): WaterPreset {
  return {
    id: String(row.id),
    label: String(row.label ?? "Cup"),
    amountMl: Number(row.amount_ml ?? 250),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: toIso(row.created_at) ?? new Date().toISOString()
  };
}

function bookToRow(row: Book): Row {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    total_pages: row.totalPages,
    cover_url: row.coverUrl,
    status: row.status,
    started_on: row.startedOn,
    completed_on: row.completedOn,
    current_page: row.currentPage,
    created_at: row.createdAt,
    updated_at: row.updatedAt
  };
}

function bookFromRow(row: Row): Book {
  return {
    id: String(row.id),
    title: String(row.title ?? "Untitled"),
    author: String(row.author ?? ""),
    totalPages: Number(row.total_pages ?? 1),
    coverUrl: str(row.cover_url),
    status: (row.status ?? "want") as Book["status"],
    startedOn: str(row.started_on),
    completedOn: str(row.completed_on),
    currentPage: Number(row.current_page ?? 0),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString()
  };
}

function chapterToRow(row: Chapter): Row {
  return {
    id: row.id,
    book_id: row.bookId,
    title: row.title,
    start_page: row.startPage,
    end_page: row.endPage,
    created_at: row.createdAt,
    updated_at: row.createdAt
  };
}

function chapterFromRow(row: Row): Chapter {
  return {
    id: String(row.id),
    bookId: String(row.book_id ?? ""),
    title: String(row.title ?? "Chapter"),
    startPage: num(row.start_page),
    endPage: num(row.end_page),
    createdAt: toIso(row.created_at) ?? new Date().toISOString()
  };
}

interface LocalRow {
  id: string;
}

interface SyncTable {
  name: string;
  table: Table<LocalRow, string>;
  toRow: (row: LocalRow) => Row;
  fromRow: (row: Row) => LocalRow;
  updatedOf: (row: LocalRow) => string;
  primaryKey: string;
}

const TABLES: SyncTable[] = [
  {
    name: "discipline_folders",
    table: db.disciplineFolders as Table<LocalRow, string>,
    toRow: (row) => folderToRow(row as DisciplineFolder),
    fromRow: (row) => folderFromRow(row),
    updatedOf: (row) => (row as DisciplineFolder).updatedAt ?? "",
    primaryKey: "user_id,id"
  },
  {
    name: "disciplines",
    table: db.disciplines as Table<LocalRow, string>,
    toRow: (row) => disciplineToRow(row as Discipline),
    fromRow: (row) => disciplineFromRow(row),
    updatedOf: (row) => (row as Discipline).updatedAt ?? "",
    primaryKey: "user_id,id"
  },
  {
    name: "activities",
    table: db.activities as Table<LocalRow, string>,
    toRow: (row) => activityToRow(row as Activity),
    fromRow: (row) => activityFromRow(row),
    updatedOf: (row) => (row as Activity).updatedAt ?? "",
    primaryKey: "user_id,id"
  },
  {
    name: "water_presets",
    table: db.waterPresets as Table<LocalRow, string>,
    toRow: (row) => presetToRow(row as WaterPreset),
    fromRow: (row) => presetFromRow(row),
    updatedOf: (row) => (row as WaterPreset).createdAt ?? "",
    primaryKey: "user_id,id"
  },
  {
    name: "books",
    table: db.books as Table<LocalRow, string>,
    toRow: (row) => bookToRow(row as Book),
    fromRow: (row) => bookFromRow(row),
    updatedOf: (row) => (row as Book).updatedAt ?? "",
    primaryKey: "user_id,id"
  },
  {
    name: "chapters",
    table: db.chapters as Table<LocalRow, string>,
    toRow: (row) => chapterToRow(row as Chapter),
    fromRow: (row) => chapterFromRow(row),
    updatedOf: (row) => (row as Chapter).createdAt ?? "",
    primaryKey: "user_id,id"
  }
];

/* ---------- pull ---------- */

async function mergeRows(target: SyncTable, remoteRows: LocalRow[]): Promise<number> {
  if (!remoteRows.length) return 0;
  const existing = await target.table.bulkGet(remoteRows.map((row) => row.id));
  const local = new Map<string, LocalRow>();
  for (const row of existing) if (row) local.set(row.id, row);
  const writes: LocalRow[] = [];
  for (const row of remoteRows) {
    const current = local.get(row.id);
    if (!current || ms(target.updatedOf(row)) > ms(target.updatedOf(current))) writes.push(row);
  }
  if (writes.length) await target.table.bulkPut(writes);
  return writes.length;
}

async function pullAll(): Promise<number> {
  const client = supabase;
  if (!client) throw new SyncError("Cloud sync is not configured.");
  let count = 0;

  for (const spec of TABLES) {
    const { data, error } = await client.from(spec.name).select("*");
    if (error) throw new SyncError(`Could not download ${spec.name}: ${error.message}`);
    const rows = (data ?? []).map((row) => spec.fromRow(row as Row));
    count += await mergeRows(spec, rows);
  }

  const { data: settingRows, error: settingsError } = await client.from("settings").select("*");
  if (settingsError) throw new SyncError(`Could not download settings: ${settingsError.message}`);
  const remote = (settingRows ?? []) as Array<{ key: string; value: unknown; updated_at: string | null }>;
  if (remote.length) {
    const localRows = await db.settings.toArray();
    const localByKey = new Map(localRows.map((row) => [row.key, row]));
    const writes = remote
      .filter((row) => row.key && !row.key.startsWith(SKIP_SETTING_PREFIX))
      .filter((row) => {
        const local = localByKey.get(row.key);
        const remoteAt = ms(row.updated_at);
        const localAt = ms(localSettingStamp(row.key));
        return !local || remoteAt > localAt;
      })
      .map((row) => ({ key: row.key, value: row.value }));
    if (writes.length) {
      await db.settings.bulkPut(writes);
      count += writes.length;
    }
  }

  return count;
}

/** Local settings have no timestamp, so changes are stamped as they are written. */
async function localSettingStamp(key: string): Promise<string | null> {
  const row = await db.settings.get(`stamp:${key}`);
  return typeof row?.value === "string" ? row.value : null;
}

/* ---------- push ---------- */

async function pushAll(userId: string): Promise<number> {
  const client = supabase;
  if (!client) throw new SyncError("Cloud sync is not configured.");
  const watermark = await getSetting<string | null>("sync.lastPushedAt", null);
  const since = watermark ? ms(watermark) : 0;
  const now = new Date().toISOString();
  let count = 0;

  for (const spec of TABLES) {
    const rows = await spec.table.toArray();
    const pending = rows
      .filter((row) => ms(spec.updatedOf(row)) > since)
      .map((row) => ({ ...spec.toRow(row), user_id: userId }));
    for (let index = 0; index < pending.length; index += CHUNK) {
      const batch = pending.slice(index, index + CHUNK);
      const { error } = await client.from(spec.name).upsert(batch, { onConflict: spec.primaryKey });
      if (error) throw new SyncError(`Could not upload ${spec.name}: ${error.message}`);
      count += batch.length;
    }
  }

  const settings = (await db.settings.toArray()).filter(
    (row) => !row.key.startsWith(SKIP_SETTING_PREFIX) && !row.key.startsWith("stamp:")
  );
  const stamped = await Promise.all(
    settings.map(async (row) => ({
      user_id: userId,
      key: row.key,
      value: row.value as never,
      updated_at: (await localSettingStamp(row.key)) ?? now
    }))
  );
  if (stamped.length) {
    const { error } = await client.from("settings").upsert(stamped, { onConflict: "user_id,key" });
    if (error) throw new SyncError(`Could not upload settings: ${error.message}`);
  }

  await setSetting("sync.lastPushedAt", now);
  return count;
}

/* ---------- deletes ---------- */

async function flushTombstones(): Promise<number> {
  const client = supabase;
  if (!client) throw new SyncError("Cloud sync is not configured.");
  const rows = await db.tombstones.toArray();
  if (!rows.length) return 0;
  const byTable = new Map<string, string[]>();
  for (const row of rows) {
    const list = byTable.get(row.table) ?? [];
    list.push(row.rowId);
    byTable.set(row.table, list);
  }
  let count = 0;
  for (const [table, ids] of byTable) {
    for (let index = 0; index < ids.length; index += CHUNK) {
      const batch = ids.slice(index, index + CHUNK);
      const { error } = await client.from(table).delete().in("id", batch);
      if (error) throw new SyncError(`Could not delete from ${table}: ${error.message}`);
      count += batch.length;
    }
  }
  await db.tombstones.clear();
  return count;
}

/* ---------- entry point ---------- */

let inFlight: Promise<SyncResult> | null = null;

export function isSyncing(): boolean {
  return inFlight !== null;
}

export async function syncNow(): Promise<SyncResult> {
  if (inFlight) return inFlight;
  const client = supabase;
  if (!client) throw new SyncError("Cloud sync is not configured.");
  const { data } = await client.auth.getUser();
  if (!data?.user) throw new SyncError("Sign in to sync your data.");

  inFlight = (async () => {
    try {
      const pulled = await pullAll();
      const pushed = await pushAll(data.user.id);
      const deleted = await flushTombstones();
      const at = new Date().toISOString();
      await setSetting("sync.lastSyncedAt", at);
      return { pulled, pushed, deleted, at };
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export async function lastSyncedAt(): Promise<string | null> {
  const value = await getSetting<string | null>("sync.lastSyncedAt", null);
  return typeof value === "string" ? value : null;
}
