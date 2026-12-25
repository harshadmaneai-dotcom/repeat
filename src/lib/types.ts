export type TrackingType = "numeric" | "event" | "duration" | "timer" | "custom" | "moment";
export type TargetPeriod = "daily" | "weekly";
export type DisciplineMode = "build" | "quit";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type BookStatus = "want" | "reading" | "completed" | "paused";
export type ActivitySource = "manual" | "quick" | "timer" | "import";

export interface TargetRevision {
  /** Local calendar date (YYYY-MM-DD) this target became effective. */
  effectiveFrom: string;
  amount: number;
  period: TargetPeriod;
  unit: string;
  daysPerWeek: number | null;
  /** When true, each saved entry counts as one session instead of its measured amount. */
  countSessions?: boolean;
  /** Stored on the revision so the mode travels with targetHistory during sync. */
  mode?: DisciplineMode;
}

export interface DisciplineFolder {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Discipline {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  tracking: TrackingType;
  kind: "builtin" | "custom";
  /** Optional folder. Folders only group disciplines; logs always stay on the discipline. */
  folderId?: string | null;
  /** "build" is the default for existing disciplines. Quit habits only log slips. */
  mode?: DisciplineMode;
  /** Local date (YYYY-MM-DD) tracking began. Used by quit habits. */
  startedOn?: string | null;
  unit: string;
  targetHistory: TargetRevision[];
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface Activity {
  id: string;
  disciplineId: string;
  tracking: TrackingType;
  /** UTC ISO timestamp. */
  occurredAt: string;
  /** Local date key (YYYY-MM-DD) computed in the device timezone when written. */
  localDate: string;
  endedAt: string | null;
  durationSec: number | null;
  value: number | null;
  unit: string | null;
  note: string | null;
  mealType: MealType | null;
  bookId: string | null;
  chapterId: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  pagesRead: number | null;
  presetLabel: string | null;
  extra: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  source: ActivitySource;
}

export interface WaterPreset {
  id: string;
  label: string;
  amountMl: number;
  sortOrder: number;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  coverUrl: string | null;
  status: BookStatus;
  startedOn: string | null;
  completedOn: string | null;
  currentPage: number;
  createdAt: string;
  updatedAt: string;
}

export interface Chapter {
  id: string;
  bookId: string;
  title: string;
  startPage: number | null;
  endPage: number | null;
  createdAt: string;
}

export type TimerState = "running" | "paused";

export interface ActiveTimer {
  id: string;
  disciplineId: string;
  sessionStartedAt: string;
  runStartedAt: string;
  accumulatedMs: number;
  state: TimerState;
  pausedAt: string | null;
  updatedAt: string;
  /** Planned length in seconds. Null means an open session that counts up. */
  targetSeconds: number | null;
  /** Set once the finish alert has rung, so it never rings twice for one session. */
  alertedAt: string | null;
}

export interface ActiveSleep {
  id: string;
  /** When the user tapped Start bedtime. */
  startedAt: string;
  updatedAt: string;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

/** A locally recorded deletion, replayed against the cloud on the next sync. */
export interface Tombstone {
  id: string;
  table: string;
  rowId: string;
  deletedAt: string;
}

export type QuickLogGroup = "daily" | "track";

export interface QuickLogSettings {
  /** Ordered shortcuts in Daily Targets. */
  daily: string[];
  /** Ordered shortcuts in Just Track. */
  track: string[];
  hidden: string[];
}

export interface AppSettings {
  weekStart: "monday" | "sunday";
  schemaVersion: number;
  lastBackupAt: string | null;
  quickLog: QuickLogSettings;
}

export interface NewActivity {
  disciplineId: string;
  /** Optional local date override, used by sleep sessions that count on the wake-up date. */
  localDate?: string;
  occurredAt?: string | Date;
  endedAt?: string | Date | null;
  durationSec?: number | null;
  value?: number | null;
  unit?: string | null;
  note?: string | null;
  mealType?: MealType | null;
  bookId?: string | null;
  chapterId?: string | null;
  pageStart?: number | null;
  pageEnd?: number | null;
  pagesRead?: number | null;
  presetLabel?: string | null;
  extra?: Record<string, unknown> | null;
  source?: ActivitySource;
}

export type ActivityPatch = Partial<
  Pick<
    Activity,
    | "occurredAt"
    | "endedAt"
    | "durationSec"
    | "value"
    | "unit"
    | "note"
    | "mealType"
    | "bookId"
    | "chapterId"
    | "pageStart"
    | "pageEnd"
    | "pagesRead"
    | "presetLabel"
    | "extra"
  >
>;
