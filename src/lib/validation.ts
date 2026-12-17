import { todayKey } from "./date";
import type { BookStatus, Discipline, NewActivity, TargetPeriod, TrackingType } from "./types";

const TRACKING_TYPES: TrackingType[] = ["numeric", "event", "duration", "timer", "custom", "moment"];
const BOOK_STATUSES: BookStatus[] = ["want", "reading", "completed", "paused"];

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function requireText(value: string | null | undefined, label: string, max = 120) {
  const text = (value ?? "").trim();
  if (!text) throw new ValidationError(`${label} is required.`);
  if (text.length > max) throw new ValidationError(`${label} must be under ${max} characters.`);
  return text;
}

export function validateTracking(value: string): TrackingType {
  if (!TRACKING_TYPES.includes(value as TrackingType)) throw new ValidationError("Unknown tracking type.");
  return value as TrackingType;
}

export function validatePeriod(value: string): TargetPeriod {
  if (value !== "daily" && value !== "weekly") throw new ValidationError("Unknown target period.");
  return value;
}

export function validateBookStatus(value: string): BookStatus {
  if (!BOOK_STATUSES.includes(value as BookStatus)) throw new ValidationError("Unknown book status.");
  return value as BookStatus;
}

export function validateActivityInput(input: NewActivity) {
  const occurred = input.occurredAt ? new Date(input.occurredAt) : new Date();
  if (Number.isNaN(occurred.getTime())) throw new ValidationError("That date and time is not valid.");
  if (occurred.getTime() > Date.now() + 60_000) throw new ValidationError("Activities cannot be logged in the future.");
  if (input.value != null && (!Number.isFinite(input.value) || input.value < 0)) throw new ValidationError("Amount must be a positive number.");
  if (input.durationSec != null && (!Number.isFinite(input.durationSec) || input.durationSec < 0)) throw new ValidationError("Duration must be a positive number.");
  if (input.note && input.note.length > 500) throw new ValidationError("Notes must be under 500 characters.");
  if (input.pageStart != null && input.pageEnd != null) {
    if (input.pageStart < 1 || input.pageEnd < 1) throw new ValidationError("Pages must start at 1.");
    if (input.pageEnd < input.pageStart) throw new ValidationError("The ending page must be after the starting page.");
  }
  if (input.pagesRead != null && (!Number.isFinite(input.pagesRead) || input.pagesRead < 0)) throw new ValidationError("Pages read must be a positive number.");
}

export function validateDisciplineInput(input: {
  name: string;
  tracking: string;
  unit: string;
  amount: number;
  period: string;
  daysPerWeek: number | null;
  mode?: string;
  startedOn?: string | null;
  folderId?: string | null;
}) {
  const name = requireText(input.name, "Name", 60);
  const mode = input.mode === "quit" ? "quit" : "build";
  const startedOn = input.startedOn ? String(input.startedOn) : null;
  if (startedOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startedOn)) throw new ValidationError("Choose a valid start date.");
    if (startedOn > todayKey()) throw new ValidationError("The start date cannot be in the future.");
  }
  const tracking = validateTracking(input.tracking);
  const unit = requireText(input.unit || "units", "Unit", 20);
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new ValidationError("Set a target greater than zero.");
  const period = validatePeriod(input.period);
  const daysPerWeek = input.daysPerWeek == null ? null : Math.round(Number(input.daysPerWeek));
  if (daysPerWeek != null && (daysPerWeek < 1 || daysPerWeek > 7)) throw new ValidationError("Days per week must be between 1 and 7.");
  return { name, tracking, unit, amount, period, daysPerWeek, mode, startedOn };
}

export function validateBookInput(input: { title: string; author?: string; totalPages: number }) {
  const title = requireText(input.title, "Title");
  const author = (input.author ?? "").trim().slice(0, 120);
  const totalPages = Math.round(Number(input.totalPages));
  if (!Number.isFinite(totalPages) || totalPages < 1) throw new ValidationError("Total pages must be at least 1.");
  return { title, author, totalPages };
}

export function sanitizeDiscipline(discipline: Discipline): Discipline {
  const targets = discipline.targetHistory.filter((target) => Number.isFinite(target.amount) && target.amount > 0);
  return {
    ...discipline,
    name: discipline.name.slice(0, 60),
    description: (discipline.description ?? "").slice(0, 240),
    targetHistory: targets.length ? targets : discipline.targetHistory
  };
}
