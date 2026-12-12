import { describe, expect, it } from "vitest";
import {
  formatMinutes,
  fromDateKey,
  isoToLocalDate,
  lastNDays,
  monthGrid,
  toDateKey,
  weekKeys,
  weekRangeLabel
} from "./date";

describe("local date keys", () => {
  it("round-trips a local calendar date without UTC drift", () => {
    const date = new Date(2026, 0, 5, 23, 45);
    expect(toDateKey(date)).toBe("2026-01-05");
    expect(toDateKey(fromDateKey("2026-01-05"))).toBe("2026-01-05");
  });

  it("buckets a UTC timestamp by the device timezone", () => {
    const lateEvening = new Date(2026, 0, 5, 23, 30).toISOString();
    expect(isoToLocalDate(lateEvening)).toBe("2026-01-05");
  });

  it("builds week keys for Monday and Sunday starts", () => {
    expect(weekKeys("2026-01-07", 1)).toEqual([
      "2026-01-05",
      "2026-01-06",
      "2026-01-07",
      "2026-01-08",
      "2026-01-09",
      "2026-01-10",
      "2026-01-11"
    ]);
    expect(weekKeys("2026-01-07", 0)[0]).toBe("2026-01-04");
  });

  it("returns the requested number of trailing days", () => {
    expect(lastNDays(3, "2026-01-07")).toEqual(["2026-01-05", "2026-01-06", "2026-01-07"]);
  });

  it("builds a full month grid that contains each day of the month", () => {
    const february = monthGrid(new Date(2026, 1, 15), 1);
    const inMonth = february.filter((day) => day.inMonth).map((day) => day.key);
    expect(inMonth[0]).toBe("2026-02-01");
    expect(inMonth[inMonth.length - 1]).toBe("2026-02-28");
    expect(february.length % 7).toBe(0);
  });

  it("labels week ranges and durations", () => {
    expect(weekRangeLabel("2026-01-07", 1)).toBe("5 Jan 2026 – 11 Jan 2026");
    expect(formatMinutes(90)).toBe("1 hr 30 min");
    expect(formatMinutes(45)).toBe("45 min");
  });
});
