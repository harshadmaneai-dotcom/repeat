import { describe, expect, it } from "vitest";
import { FOLLOW_WINDOW_MS, isNearNow, resolveLogTimestamp } from "./logWhen";
import { dateTimeInputValue, nowDateTimeValue } from "./date";

const at = (hour: number, minute: number, second = 0) => new Date(2026, 11, 13, hour, minute, second, 0);

describe("log time follows the clock", () => {
  it("saves the moment of the tap, not the time the field was last set", () => {
    // The field still shows 10:34 because the page was left open.
    expect(resolveLogTimestamp("2026-12-13T10:34", false, at(10, 40).getTime())).toBe(at(10, 40).toISOString());
  });

  it("keeps a time the user pinned, even after minutes pass", () => {
    expect(resolveLogTimestamp("2026-12-13T10:34", true, at(10, 40).getTime())).toBe(at(10, 34).toISOString());
  });

  it("keeps a backdated day the user picked", () => {
    expect(resolveLogTimestamp("2026-12-11T09:00", true, at(10, 40).getTime())).toBe(new Date(2026, 11, 11, 9, 0).toISOString());
  });

  it("treats a pick inside the window as now", () => {
    const now = at(10, 40);
    expect(isNearNow(dateTimeInputValue(at(10, 39, 30).toISOString()), now.getTime())).toBe(true);
    expect(isNearNow("2026-12-13T10:34", now.getTime())).toBe(false);
    expect(FOLLOW_WINDOW_MS).toBe(120_000);
  });

  it("never follows a past day", () => {
    expect(isNearNow("2026-12-12T10:40", at(10, 40).getTime())).toBe(false);
  });

  it("falls back to the clock for an unreadable value", () => {
    expect(resolveLogTimestamp("not a date", true, at(10, 40).getTime())).toBe(at(10, 40).toISOString());
    expect(nowDateTimeValue()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});
