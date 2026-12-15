import { describe, expect, it } from "vitest";
import { FOLLOW_WINDOW_MS, isNearNow, resolveLogTimestamp } from "./logWhen";
import { dateTimeInputValue, nowDateTimeValue } from "./date";

/** Today at the given time, so the test does not break when the date changes. */
const at = (hour: number, minute: number, second = 0) => {
  const date = new Date();
  date.setHours(hour, minute, second, 0);
  return date;
};

/** The value a datetime field holds for today at that time. */
const fieldValue = (hour: number, minute: number) => dateTimeInputValue(at(hour, minute).toISOString());

describe("log time follows the clock", () => {
  it("saves the moment of the tap, not the time the field was last set", () => {
    // The field still shows 10:34 because the page was left open.
    expect(resolveLogTimestamp(fieldValue(10, 34), false, at(10, 40).getTime())).toBe(at(10, 40).toISOString());
  });

  it("keeps a time the user pinned, even after minutes pass", () => {
    expect(resolveLogTimestamp(fieldValue(10, 34), true, at(10, 40).getTime())).toBe(at(10, 34).toISOString());
  });

  it("keeps a backdated day the user picked", () => {
    const earlier = new Date(at(10, 40).getTime() - 2 * 24 * 60 * 60 * 1000);
    earlier.setHours(9, 0, 0, 0);
    expect(resolveLogTimestamp(dateTimeInputValue(earlier.toISOString()), true, at(10, 40).getTime())).toBe(
      earlier.toISOString()
    );
  });

  it("treats a pick inside the window as now", () => {
    const now = at(10, 40);
    expect(isNearNow(dateTimeInputValue(at(10, 39, 30).toISOString()), now.getTime())).toBe(true);
    expect(isNearNow(fieldValue(10, 34), now.getTime())).toBe(false);
    expect(FOLLOW_WINDOW_MS).toBe(120_000);
  });

  it("never follows a past day", () => {
    const yesterday = new Date(at(10, 40).getTime() - 24 * 60 * 60 * 1000);
    yesterday.setHours(10, 40, 0, 0);
    expect(isNearNow(dateTimeInputValue(yesterday.toISOString()), at(10, 40).getTime())).toBe(false);
  });

  it("falls back to the clock for an unreadable value", () => {
    expect(resolveLogTimestamp("not a date", true, at(10, 40).getTime())).toBe(at(10, 40).toISOString());
    expect(nowDateTimeValue()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});
