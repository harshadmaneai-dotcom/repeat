import { formatMinutes, formatTime } from "./date";
import { formatAmount, measureOf } from "./stats";
import type { Activity, MealType } from "./types";

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack"
};

export const MEAL_OPTIONS: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" }
];

export function activityTitle(activity: Activity, disciplineName: string, bookTitle?: string, quit = false): string {
  if (activity.mealType) return MEAL_LABELS[activity.mealType];
  if (activity.bookId) return bookTitle ?? "Reading session";
  if (quit) {
    const habit = disciplineName.replace(/^quit\s+/i, "").trim() || disciplineName;
    return `Logged ${habit.charAt(0).toLowerCase()}${habit.slice(1)}`;
  }
  if (activity.tracking === "timer") return `${disciplineName} session`;
  if (activity.tracking === "duration") return activity.note?.trim() || disciplineName;
  return disciplineName;
}

export function activityDetail(activity: Activity, bookTitle?: string): string {
  const parts: string[] = [];
  if (activity.tracking === "numeric" || activity.tracking === "custom") {
    if (activity.value != null) parts.push(formatAmount(activity.value, activity.unit ?? ""));
    if (activity.presetLabel) parts.push(activity.presetLabel);
  }
  if (activity.tracking === "timer" || activity.tracking === "duration") {
    if (activity.durationSec != null) parts.push(formatAmount(activity.durationSec / 60, "min"));
    if (activity.endedAt) parts.push(`${formatTime(activity.occurredAt)} – ${formatTime(activity.endedAt)}`);
  }
  if (activity.tracking === "moment" && activity.endedAt && activity.durationSec != null) {
    parts.push(formatMinutes(activity.durationSec / 60));
    parts.push(`${formatTime(activity.occurredAt)} – ${formatTime(activity.endedAt)}`);
  }
  if (activity.bookId) {
    if (bookTitle) parts.push(bookTitle);
    if (activity.pageStart != null && activity.pageEnd != null) parts.push(`p. ${activity.pageStart}–${activity.pageEnd}`);
    if (activity.pagesRead != null) parts.push(formatAmount(activity.pagesRead, "pages"));
  }
  if (activity.mealType && activity.note) parts.push(activity.note);
  if (!parts.length && activity.note) parts.push(activity.note);
  return parts.join(" · ");
}

export function activityNote(activity: Activity): string | null {
  if (activity.mealType && activity.note) return activity.note;
  if (activity.bookId && activity.note) return activity.note;
  if ((activity.tracking === "duration" || activity.tracking === "timer") && activity.note) return activity.note;
  return null;
}

export function activityMeasureLabel(activity: Activity): string {
  return formatAmount(measureOf(activity), activity.unit ?? "");
}
