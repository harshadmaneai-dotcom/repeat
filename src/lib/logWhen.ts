import { isTodayValue } from "./date";

/**
 * A time picked within this window of the clock still counts as "now", so a
 * quick tap on the picker does not freeze the field.
 */
export const FOLLOW_WINDOW_MS = 120_000;

/** True when a chosen day and time is close enough to count as the current moment. */
export function isNearNow(value: string, nowMs: number): boolean {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  if (!isTodayValue(value)) return false;
  return Math.abs(date.getTime() - nowMs) < FOLLOW_WINDOW_MS;
}

/**
 * The timestamp to save. While the field follows the clock this is the moment
 * the button was pressed, not the moment the page loaded.
 */
export function resolveLogTimestamp(value: string, pinned: boolean, nowMs: number): string {
  const date = pinned ? new Date(value) : new Date(nowMs);
  return (Number.isNaN(date.getTime()) ? new Date(nowMs) : date).toISOString();
}
