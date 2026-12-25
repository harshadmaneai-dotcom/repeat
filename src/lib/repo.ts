import { db, recordTombstone, stampSetting } from "./db";
import { isoToLocalDate, nowIso, todayKey } from "./date";
import { newId } from "./utils";
import { disciplineMode, quitStartKey } from "./stats";
import {
  ValidationError,
  validateActivityInput,
  validateBookInput,
  validateBookStatus,
  validateDisciplineInput
} from "./validation";
import type {
  ActiveSleep,
  ActiveTimer,
  Activity,
  ActivityPatch,
  Book,
  BookStatus,
  Chapter,
  Discipline,
  DisciplineFolder,
  DisciplineMode,
  NewActivity,
  TargetPeriod,
  TrackingType,
  WaterPreset
} from "./types";

function asIso(value: string | Date | null | undefined): string | null {
  if (value == null || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new ValidationError("That date and time is not valid.");
  return date.toISOString();
}

export async function createActivity(input: NewActivity): Promise<Activity> {
  validateActivityInput(input);
  const discipline = await db.disciplines.get(input.disciplineId);
  if (!discipline) throw new ValidationError("That discipline no longer exists.");
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
  const occurredIso = occurredAt.toISOString();
  const endedIso = asIso(input.endedAt);
  if (endedIso && new Date(endedIso).getTime() < occurredAt.getTime()) {
    throw new ValidationError("The end time must be after the start time.");
  }
  const now = nowIso();
  const activity: Activity = {
    id: newId(),
    disciplineId: discipline.id,
    tracking: discipline.tracking,
    occurredAt: occurredIso,
    localDate: input.localDate ?? isoToLocalDate(occurredIso),
    endedAt: endedIso,
    durationSec: input.durationSec ?? null,
    value: input.value ?? null,
    unit: input.unit ?? discipline.unit,
    note: input.note?.trim() || null,
    mealType: input.mealType ?? null,
    bookId: input.bookId ?? null,
    chapterId: input.chapterId ?? null,
    pageStart: input.pageStart ?? null,
    pageEnd: input.pageEnd ?? null,
    pagesRead: input.pagesRead ?? null,
    presetLabel: input.presetLabel ?? null,
    extra: input.extra ?? null,
    createdAt: now,
    updatedAt: now,
    source: input.source ?? "manual"
  };
  await db.activities.add(activity);
  return activity;
}

export async function updateActivity(id: string, patch: ActivityPatch): Promise<Activity> {
  const existing = await db.activities.get(id);
  if (!existing) throw new ValidationError("That activity was not found.");
  const occurredAt = patch.occurredAt ?? existing.occurredAt;
  const merged: NewActivity = {
    disciplineId: existing.disciplineId,
    occurredAt,
    endedAt: patch.endedAt !== undefined ? patch.endedAt : existing.endedAt,
    durationSec: patch.durationSec !== undefined ? patch.durationSec : existing.durationSec,
    value: patch.value !== undefined ? patch.value : existing.value,
    unit: patch.unit !== undefined ? patch.unit : existing.unit,
    note: patch.note !== undefined ? patch.note : existing.note,
    mealType: patch.mealType !== undefined ? patch.mealType : existing.mealType,
    bookId: patch.bookId !== undefined ? patch.bookId : existing.bookId,
    chapterId: patch.chapterId !== undefined ? patch.chapterId : existing.chapterId,
    pageStart: patch.pageStart !== undefined ? patch.pageStart : existing.pageStart,
    pageEnd: patch.pageEnd !== undefined ? patch.pageEnd : existing.pageEnd,
    pagesRead: patch.pagesRead !== undefined ? patch.pagesRead : existing.pagesRead,
    presetLabel: patch.presetLabel !== undefined ? patch.presetLabel : existing.presetLabel,
    extra: patch.extra !== undefined ? patch.extra : existing.extra
  };
  validateActivityInput(merged);
  const occurredIso = new Date(merged.occurredAt!).toISOString();
  // A completed sleep session belongs to the local date the user woke up.
  const sleepSession = existing.disciplineId === "sleep" && (merged.durationSec ?? 0) > 0 && merged.endedAt;
  const next: Activity = {
    ...existing,
    ...patch,
    occurredAt: occurredIso,
    localDate: sleepSession ? isoToLocalDate(merged.endedAt!) : isoToLocalDate(occurredIso),
    updatedAt: nowIso()
  };
  await db.activities.put(next);
  if (next.bookId) await syncBookProgress(next.bookId);
  return next;
}

export async function deleteActivity(id: string): Promise<void> {
  const existing = await db.activities.get(id);
  await db.activities.delete(id);
  await recordTombstone("activities", id);
  if (existing?.bookId) await syncBookProgress(existing.bookId);
}

export async function logMeal(disciplineId: string, mealType: Activity["mealType"], note?: string, at?: string): Promise<Activity> {
  const occurredAt = at ? new Date(at).toISOString() : nowIso();
  const localDate = isoToLocalDate(occurredAt);
  const recent = await db.activities
    .where("disciplineId")
    .equals(disciplineId)
    .and((item) => item.localDate === localDate && item.mealType === mealType)
    .toArray();
  const duplicate = recent.find((item) => Date.now() - new Date(item.createdAt).getTime() < 45_000);
  if (duplicate) return duplicate;
  return createActivity({
    disciplineId,
    occurredAt,
    mealType,
    note: note ?? null,
    value: 1,
    source: "quick"
  });
}

export async function addWater(disciplineId: string, amountMl: number, presetLabel?: string, at?: string): Promise<Activity> {
  if (!Number.isFinite(amountMl) || amountMl <= 0 || amountMl > 5000) {
    throw new ValidationError("Enter a water amount between 1 and 5000 ml.");
  }
  return createActivity({
    disciplineId,
    occurredAt: at ?? nowIso(),
    value: Math.round(amountMl),
    unit: "ml",
    presetLabel: presetLabel ?? null,
    source: "quick"
  });
}

export async function listWaterPresets(): Promise<WaterPreset[]> {
  return db.waterPresets.orderBy("sortOrder").toArray();
}

export async function saveWaterPreset(preset: { id?: string; label: string; amountMl: number }): Promise<WaterPreset> {
  const label = preset.label.trim();
  const amountMl = Math.round(Number(preset.amountMl));
  if (!label) throw new ValidationError("Give the cup a name.");
  if (!Number.isFinite(amountMl) || amountMl < 1 || amountMl > 5000) throw new ValidationError("Cup size must be between 1 and 5000 ml.");
  const existing = preset.id ? await db.waterPresets.get(preset.id) : undefined;
  const row: WaterPreset = {
    id: existing?.id ?? newId(),
    label: label.slice(0, 30),
    amountMl,
    sortOrder: existing?.sortOrder ?? Date.now(),
    createdAt: existing?.createdAt ?? nowIso()
  };
  await db.waterPresets.put(row);
  return row;
}

export async function deleteWaterPreset(id: string): Promise<void> {
  await db.waterPresets.delete(id);
  await recordTombstone("water_presets", id);
}

export interface DisciplineFormValues {
  name: string;
  description: string;
  icon: string;
  color: string;
  tracking: TrackingType;
  unit: string;
  amount: number;
  period: TargetPeriod;
  daysPerWeek: number | null;
  /** Count entries as sessions instead of measuring their amount. */
  countSessions?: boolean;
  mode?: DisciplineMode;
  /** Local date (YYYY-MM-DD) tracking began. Used by quit habits. */
  startedOn?: string | null;
  folderId?: string | null;
}

function cleanFolderName(name: string): string {
  const text = name.trim();
  if (!text) throw new ValidationError("Folder name is required.");
  if (text.length > 60) throw new ValidationError("Folder name must be under 60 characters.");
  return text;
}

async function assertFolderExists(folderId: string | null | undefined): Promise<string | null> {
  if (!folderId) return null;
  const folder = await db.disciplineFolders.get(folderId);
  if (!folder) throw new ValidationError("That folder was not found.");
  return folder.id;
}

export async function createDisciplineFolder(name: string): Promise<DisciplineFolder> {
  const clean = cleanFolderName(name);
  const folders = await db.disciplineFolders.toArray();
  if (folders.some((folder) => folder.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) {
    throw new ValidationError("A folder with that name already exists.");
  }
  const now = nowIso();
  const folder: DisciplineFolder = {
    id: newId(),
    name: clean,
    sortOrder: Math.max(0, ...folders.map((item) => item.sortOrder)) + 10,
    createdAt: now,
    updatedAt: now
  };
  await db.disciplineFolders.add(folder);
  return folder;
}

export async function updateDisciplineFolder(id: string, name: string): Promise<DisciplineFolder> {
  const existing = await db.disciplineFolders.get(id);
  if (!existing) throw new ValidationError("That folder was not found.");
  const clean = cleanFolderName(name);
  const folders = await db.disciplineFolders.toArray();
  if (folders.some((folder) => folder.id !== id && folder.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) {
    throw new ValidationError("A folder with that name already exists.");
  }
  const next: DisciplineFolder = { ...existing, name: clean, updatedAt: nowIso() };
  await db.disciplineFolders.put(next);
  return next;
}

export async function deleteDisciplineFolder(id: string): Promise<void> {
  const existing = await db.disciplineFolders.get(id);
  if (!existing) return;
  const now = nowIso();
  await db.transaction("rw", db.disciplineFolders, db.disciplines, async () => {
    const members = await db.disciplines.where("folderId").equals(id).toArray();
    await Promise.all(
      members.map((discipline) =>
        db.disciplines.update(discipline.id, { folderId: null, updatedAt: now })
      )
    );
    await db.disciplineFolders.delete(id);
  });
  await recordTombstone("discipline_folders", id);
}

export async function reorderDisciplineFolders(ids: string[]): Promise<void> {
  const now = nowIso();
  await db.transaction("rw", db.disciplineFolders, async () => {
    await Promise.all(
      ids.map((id, index) => db.disciplineFolders.update(id, { sortOrder: index * 10, updatedAt: now }))
    );
  });
}

export async function setDisciplineFolder(disciplineId: string, folderId: string | null): Promise<void> {
  const discipline = await db.disciplines.get(disciplineId);
  if (!discipline) throw new ValidationError("That discipline was not found.");
  const clean = await assertFolderExists(folderId);
  await db.disciplines.update(disciplineId, { folderId: clean, updatedAt: nowIso() });
}

export async function createDiscipline(values: DisciplineFormValues): Promise<Discipline> {
  const clean = validateDisciplineInput(values);
  const all = await db.disciplines.toArray();
  const now = nowIso();
  const today = todayKey();
  const quitting = clean.mode === "quit";
  const quitStart = clean.startedOn ?? today;
  const folderId = await assertFolderExists(values.folderId);
  const row: Discipline = {
    id: newId(),
    name: clean.name,
    description: values.description.trim(),
    icon: values.icon,
    color: values.color,
    tracking: quitting ? "event" : clean.tracking,
    kind: "custom",
    folderId,
    mode: quitting ? "quit" : "build",
    startedOn: quitting ? quitStart : null,
    unit: quitting ? "log" : clean.unit,
    targetHistory: [
      {
        effectiveFrom: quitting ? quitStart : today,
        amount: quitting ? 1 : clean.amount,
        period: quitting ? "daily" : clean.period,
        unit: quitting ? "log" : clean.unit,
        daysPerWeek: quitting ? null : clean.daysPerWeek,
        ...(quitting ? { mode: "quit" as const } : {})
      }
    ],
    enabled: true,
    sortOrder: Math.max(0, ...all.map((item) => item.sortOrder)) + 10,
    createdAt: now,
    updatedAt: now,
    archivedAt: null
  };
  await db.disciplines.add(row);
  return row;
}

export async function updateDiscipline(id: string, values: DisciplineFormValues): Promise<Discipline> {
  const existing = await db.disciplines.get(id);
  if (!existing) throw new ValidationError("That discipline was not found.");
  const clean = validateDisciplineInput(values);
  const folderId = values.folderId === undefined ? existing.folderId ?? null : await assertFolderExists(values.folderId);
  // Mode is chosen at creation. A quit habit keeps its log-only shape when edited.
  if (disciplineMode(existing) === "quit") {
    // The quit revision carries the start date through sync, so keep it in step.
    const nextStart = clean.startedOn ?? quitStartKey(existing);
    const hasQuitRevision = existing.targetHistory.some((revision) => revision.mode === "quit");
    const targetHistory = hasQuitRevision
      ? existing.targetHistory.map((revision) =>
          revision.mode === "quit" ? { ...revision, effectiveFrom: nextStart } : revision
        )
      : [
          {
            effectiveFrom: nextStart,
            amount: 1,
            period: "daily" as const,
            unit: "log",
            daysPerWeek: null,
            mode: "quit" as const
          },
          ...existing.targetHistory
        ];
    const next: Discipline = {
      ...existing,
      mode: "quit",
      name: clean.name,
      description: values.description.trim(),
      icon: values.icon,
      color: values.color,
      startedOn: nextStart,
      folderId,
      targetHistory,
      updatedAt: nowIso()
    };
    await db.disciplines.put(next);
    return next;
  }
  const latest = existing.targetHistory[existing.targetHistory.length - 1];
  // Existing callers do not pass countSessions, so keep the current choice.
  const countSessions = values.countSessions ?? latest?.countSessions ?? false;
  const targetChanged =
    !latest ||
    latest.amount !== clean.amount ||
    latest.period !== clean.period ||
    latest.unit !== clean.unit ||
    latest.daysPerWeek !== clean.daysPerWeek ||
    Boolean(latest.countSessions) !== countSessions;
  const targetHistory = targetChanged
    ? [
        ...existing.targetHistory,
        {
          effectiveFrom: todayKey(),
          amount: clean.amount,
          period: clean.period,
          unit: clean.unit,
          daysPerWeek: clean.daysPerWeek,
          ...(countSessions ? { countSessions: true } : {})
        }
      ]
    : existing.targetHistory;
  const next: Discipline = {
    ...existing,
    name: clean.name,
    description: values.description.trim(),
    icon: values.icon,
    color: values.color,
    tracking: clean.tracking,
    unit: clean.unit,
    folderId,
    targetHistory,
    updatedAt: nowIso()
  };
  await db.disciplines.put(next);
  return next;
}

export async function setDisciplineEnabled(id: string, enabled: boolean): Promise<void> {
  await db.disciplines.update(id, { enabled, archivedAt: enabled ? null : nowIso(), updatedAt: nowIso() });
}

export async function deleteDiscipline(id: string): Promise<void> {
  const discipline = await db.disciplines.get(id);
  if (!discipline) return;
  if (discipline.kind === "builtin") {
    await setDisciplineEnabled(id, false);
    return;
  }
  await db.transaction("rw", db.disciplines, db.activities, async () => {
    await db.activities.where("disciplineId").equals(id).delete();
    await db.disciplines.delete(id);
  });
  await recordTombstone("disciplines", id);
}

export async function reorderDisciplines(ids: string[]): Promise<void> {
  await db.transaction("rw", db.disciplines, async () => {
    await Promise.all(ids.map((id, index) => db.disciplines.update(id, { sortOrder: index * 10 })));
  });
}

export async function createBook(input: { title: string; author: string; totalPages: number; status: BookStatus; coverUrl?: string | null }): Promise<Book> {
  const clean = validateBookInput(input);
  const status = validateBookStatus(input.status);
  const now = nowIso();
  const book: Book = {
    id: newId(),
    title: clean.title,
    author: clean.author,
    totalPages: clean.totalPages,
    coverUrl: input.coverUrl?.trim() || null,
    status,
    startedOn: status === "reading" ? todayKey() : null,
    completedOn: status === "completed" ? todayKey() : null,
    currentPage: status === "completed" ? clean.totalPages : 0,
    createdAt: now,
    updatedAt: now
  };
  await db.books.add(book);
  return book;
}

export async function updateBook(id: string, patch: Partial<Pick<Book, "title" | "author" | "totalPages" | "coverUrl" | "status">>): Promise<Book> {
  const book = await db.books.get(id);
  if (!book) throw new ValidationError("That book was not found.");
  const title = patch.title !== undefined ? patch.title.trim() : book.title;
  if (!title) throw new ValidationError("Title is required.");
  const totalPages = patch.totalPages !== undefined ? Math.round(Number(patch.totalPages)) : book.totalPages;
  if (!Number.isFinite(totalPages) || totalPages < 1) throw new ValidationError("Total pages must be at least 1.");
  const status = patch.status !== undefined ? validateBookStatus(patch.status) : book.status;
  const next: Book = {
    ...book,
    title,
    author: patch.author !== undefined ? patch.author.trim() : book.author,
    totalPages,
    coverUrl: patch.coverUrl !== undefined ? patch.coverUrl?.trim() || null : book.coverUrl,
    status,
    startedOn: status !== "want" ? book.startedOn ?? todayKey() : null,
    completedOn: status === "completed" ? book.completedOn ?? todayKey() : status === "reading" ? null : book.completedOn,
    updatedAt: nowIso()
  };
  await db.books.put(next);
  return next;
}

export async function deleteBook(id: string): Promise<void> {
  await db.transaction("rw", db.books, db.chapters, db.activities, async () => {
    await db.activities.where("bookId").equals(id).modify({ bookId: null, chapterId: null });
    await db.chapters.where("bookId").equals(id).delete();
    await db.books.delete(id);
  });
  await recordTombstone("books", id);
}

export async function addChapter(input: { bookId: string; title: string; startPage?: number | null; endPage?: number | null }): Promise<Chapter> {
  const title = input.title.trim();
  if (!title) throw new ValidationError("Chapter title is required.");
  const chapter: Chapter = {
    id: newId(),
    bookId: input.bookId,
    title: title.slice(0, 80),
    startPage: input.startPage ?? null,
    endPage: input.endPage ?? null,
    createdAt: nowIso()
  };
  await db.chapters.add(chapter);
  return chapter;
}

export async function deleteChapter(id: string): Promise<void> {
  await db.chapters.delete(id);
  await recordTombstone("chapters", id);
}

async function syncBookProgress(bookId: string): Promise<void> {
  const book = await db.books.get(bookId);
  if (!book) return;
  const sessions = await db.activities.where("bookId").equals(bookId).toArray();
  const furthest = sessions.reduce((max, item) => Math.max(max, item.pageEnd ?? 0, item.pageStart ?? 0), 0);
  const completed = furthest >= book.totalPages;
  await db.books.update(bookId, {
    currentPage: Math.min(furthest, book.totalPages),
    status: completed && book.status !== "paused" ? "completed" : book.status,
    completedOn: completed ? book.completedOn ?? todayKey() : null,
    updatedAt: nowIso()
  });
}

export async function logReadingSession(input: {
  disciplineId: string;
  bookId: string;
  chapterId?: string | null;
  pageStart: number;
  pageEnd: number;
  durationSec?: number | null;
  note?: string;
  occurredAt?: string;
}): Promise<Activity> {
  const book = await db.books.get(input.bookId);
  if (!book) throw new ValidationError("That book was not found.");
  if (input.pageEnd > book.totalPages) throw new ValidationError(`This book has ${book.totalPages} pages.`);
  const pagesRead = input.pageEnd - input.pageStart;
  if (pagesRead < 0) throw new ValidationError("The ending page must be after the starting page.");
  const activity = await createActivity({
    disciplineId: input.disciplineId,
    occurredAt: input.occurredAt ?? nowIso(),
    value: pagesRead,
    unit: "pages",
    note: input.note ?? null,
    bookId: input.bookId,
    chapterId: input.chapterId ?? null,
    pageStart: input.pageStart,
    pageEnd: input.pageEnd,
    pagesRead,
    durationSec: input.durationSec ?? null,
    source: "quick"
  });
  if (!book.startedOn) await db.books.update(book.id, { startedOn: todayKey() });
  if (book.status === "want") await db.books.update(book.id, { status: "reading", startedOn: book.startedOn ?? todayKey() });
  await syncBookProgress(book.id);
  return activity;
}

export async function getActiveTimer(): Promise<ActiveTimer | undefined> {
  return db.activeTimers.get("active");
}

export async function startTimer(disciplineId: string, targetSeconds: number | null = null): Promise<ActiveTimer> {
  const existing = await getActiveTimer();
  if (existing) throw new ValidationError("A timer is already in progress.");
  const now = nowIso();
  const timer: ActiveTimer = {
    id: "active",
    disciplineId,
    sessionStartedAt: now,
    runStartedAt: now,
    accumulatedMs: 0,
    state: "running",
    pausedAt: null,
    updatedAt: now,
    targetSeconds: targetSeconds && targetSeconds > 0 ? Math.round(targetSeconds) : null,
    alertedAt: null
  };
  await db.activeTimers.put(timer);
  return timer;
}

/** Change the planned length of the session in progress. The alert can ring again. */
export async function setTimerTarget(targetSeconds: number | null): Promise<ActiveTimer | undefined> {
  const timer = await getActiveTimer();
  if (!timer) return undefined;
  const next: ActiveTimer = {
    ...timer,
    targetSeconds: targetSeconds && targetSeconds > 0 ? Math.round(targetSeconds) : null,
    alertedAt: null,
    updatedAt: nowIso()
  };
  await db.activeTimers.put(next);
  return next;
}

/** Remember that the finish alert sounded, so a resume does not ring it again. */
export async function markTimerAlerted(): Promise<void> {
  const timer = await getActiveTimer();
  if (!timer || timer.alertedAt) return;
  await db.activeTimers.put({ ...timer, alertedAt: nowIso(), updatedAt: nowIso() });
}

export function timerElapsedMs(timer: ActiveTimer, at = Date.now()): number {
  const running = timer.state === "running" ? Math.max(0, at - new Date(timer.runStartedAt).getTime()) : 0;
  return timer.accumulatedMs + running;
}

export async function pauseTimer(): Promise<ActiveTimer | undefined> {
  const timer = await getActiveTimer();
  if (!timer || timer.state !== "running") return timer;
  const now = nowIso();
  const next: ActiveTimer = {
    ...timer,
    accumulatedMs: timerElapsedMs(timer),
    state: "paused",
    pausedAt: now,
    updatedAt: now
  };
  await db.activeTimers.put(next);
  return next;
}

export async function resumeTimer(): Promise<ActiveTimer | undefined> {
  const timer = await getActiveTimer();
  if (!timer || timer.state !== "paused") return timer;
  const now = nowIso();
  const next: ActiveTimer = {
    ...timer,
    state: "running",
    runStartedAt: now,
    pausedAt: null,
    updatedAt: now
  };
  await db.activeTimers.put(next);
  return next;
}

export async function clearTimer(): Promise<void> {
  await db.activeTimers.delete("active");
}

export async function getActiveSleep(): Promise<ActiveSleep | undefined> {
  return db.activeSleep.get("active");
}

/** Starts bedtime tracking at `at` (usually now). Only one bedtime session can run. */
export async function startSleepSession(at: string | Date = new Date()): Promise<ActiveSleep> {
  const start = new Date(at);
  if (Number.isNaN(start.getTime())) throw new ValidationError("That bedtime is not valid.");
  if (start.getTime() > Date.now() + 60_000) throw new ValidationError("Bedtime cannot be in the future.");
  const existing = await db.activeSleep.get("active");
  if (existing) throw new ValidationError("Sleep tracking is already active.");
  const session: ActiveSleep = { id: "active", startedAt: start.toISOString(), updatedAt: nowIso() };
  await db.activeSleep.put(session);
  return session;
}

/** Ends tracking without saving a sleep entry. */
export async function cancelSleepSession(): Promise<void> {
  await db.activeSleep.delete("active");
}

/**
 * Saves the tracked night as one sleep entry: bedtime, wake-up time and total
 * duration. Works across midnight because the duration is the gap between them.
 */
export async function finishSleepSession(wakeAt: string | Date = new Date()): Promise<Activity> {
  const session = await db.activeSleep.get("active");
  if (!session) throw new ValidationError("No bedtime session is running.");
  const wake = new Date(wakeAt);
  if (Number.isNaN(wake.getTime())) throw new ValidationError("Choose a valid wake-up time.");
  if (wake.getTime() > Date.now() + 60_000) throw new ValidationError("Wake-up time cannot be in the future.");
  const gapMs = wake.getTime() - new Date(session.startedAt).getTime();
  if (gapMs <= 0) throw new ValidationError("Wake-up time must be after bedtime.");
  if (gapMs > 24 * 60 * 60 * 1000) throw new ValidationError("Wake-up time must be within 24 hours of bedtime.");
  const durationSec = Math.max(1, Math.round(gapMs / 1000));
  const activity = await createActivity({
    disciplineId: "sleep",
    occurredAt: session.startedAt,
    // The session counts on the local date the user woke up, even across midnight.
    localDate: isoToLocalDate(wake),
    endedAt: wake.toISOString(),
    durationSec,
    value: 1,
    unit: "log",
    source: "timer"
  });
  await db.activeSleep.delete("active");
  return activity;
}

export async function saveTimerSession(timer: ActiveTimer): Promise<Activity> {
  const rawSec = Math.max(0, Math.round(timerElapsedMs(timer) / 1000));
  // A finished session lasts its planned length. Waiting to press Save must not
  // add the minutes spent looking at the complete screen.
  const durationSec = timer.targetSeconds && timer.targetSeconds > 0 ? Math.min(rawSec, timer.targetSeconds) : rawSec;
  const endedAt = new Date(new Date(timer.sessionStartedAt).getTime() + durationSec * 1000).toISOString();
  const activity = await createActivity({
    disciplineId: timer.disciplineId,
    occurredAt: timer.sessionStartedAt,
    endedAt,
    durationSec,
    unit: "min",
    source: "timer"
  });
  await clearTimer();
  return activity;
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row ? (row.value as T) : fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
  if (!key.startsWith("sync.")) await stampSetting(key);
}

export async function getWeekStart(): Promise<0 | 1> {
  const value = await getSetting<string>("weekStart", "monday");
  return value === "sunday" ? 0 : 1;
}
