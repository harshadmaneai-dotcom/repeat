import { describe, expect, it } from "vitest";
import type { Activity, Discipline } from "./types";
import {
  buildSleepNights,
  consistencyForRange,
  groupByDate,
  mealStats,
  progressForDate,
  quitDayStatus,
  quitStats,
  readingStats,
  sleepStats,
  streakFor,
  targetForDate,
  timerStats,
  waterStats
} from "./stats";

function discipline(overrides: Partial<Discipline> = {}): Discipline {
  return {
    id: "water",
    name: "Water",
    description: "",
    icon: "droplets",
    color: "#2ee6b6",
    tracking: "numeric",
    kind: "builtin",
    unit: "ml",
    targetHistory: [{ effectiveFrom: "1970-01-01", amount: 2000, period: "daily", unit: "ml", daysPerWeek: null }],
    enabled: true,
    sortOrder: 10,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    archivedAt: null,
    ...overrides
  };
}

function activity(localDate: string, value: number, hour = 9, disciplineId = "water"): Activity {
  const occurredAt = new Date(`${localDate}T${String(hour).padStart(2, "0")}:00:00`).toISOString();
  return {
    id: `${localDate}-${hour}-${value}`,
    disciplineId,
    tracking: "numeric",
    occurredAt,
    localDate,
    endedAt: null,
    durationSec: null,
    value,
    unit: "ml",
    note: null,
    mealType: null,
    bookId: null,
    chapterId: null,
    pageStart: null,
    pageEnd: null,
    pagesRead: null,
    presetLabel: null,
    extra: null,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    source: "manual"
  };
}

describe("target history", () => {
  it("scores a past day against the revision active then", () => {
    const item = discipline({
      targetHistory: [
        { effectiveFrom: "1970-01-01", amount: 2000, period: "daily", unit: "ml", daysPerWeek: null },
        { effectiveFrom: "2026-02-01", amount: 3000, period: "daily", unit: "ml", daysPerWeek: null }
      ]
    });
    expect(targetForDate(item, "2026-01-20").amount).toBe(2000);
    expect(targetForDate(item, "2026-03-01").amount).toBe(3000);
  });
});

describe("progress", () => {
  it("sums a daily target and caps the percentage", () => {
    const grouped = groupByDate([activity("2026-01-05", 1200), activity("2026-01-05", 1600, 14)]);
    const progress = progressForDate(discipline(), grouped, "2026-01-05", 1);
    expect(progress.current).toBe(2800);
    expect(progress.pct).toBe(100);
    expect(progress.met).toBe(true);
  });

  it("counts one session per entry when the target uses sessions", () => {
    const meditation = discipline({
      id: "meditation",
      name: "Meditation",
      tracking: "timer",
      unit: "min",
      targetHistory: [
        { effectiveFrom: "1970-01-01", amount: 1, period: "daily", unit: "min", daysPerWeek: null, countSessions: true }
      ]
    });
    const session = { ...activity("2026-01-05", 0, 9, "meditation"), tracking: "timer" as const, durationSec: 600 };
    const grouped = groupByDate([session]);
    const progress = progressForDate(meditation, grouped, "2026-01-05", 1);
    expect(progress.current).toBe(1);
    expect(progress.met).toBe(true);
    expect(progress.unit).toBe("sessions");
    expect(progress.targetLabel).toBe("1 session / day");
  });

  it("sums weekly targets across the week", () => {
    const exercise = discipline({
      id: "exercise",
      tracking: "duration",
      unit: "min",
      targetHistory: [{ effectiveFrom: "1970-01-01", amount: 150, period: "weekly", unit: "min", daysPerWeek: 3 }]
    });
    const sessions = [activity("2026-01-05", 0, 9, "exercise"), activity("2026-01-07", 0, 9, "exercise")];
    sessions[0]!.tracking = "duration";
    sessions[1]!.tracking = "duration";
    sessions[0]!.durationSec = 40 * 60;
    sessions[1]!.durationSec = 30 * 60;
    const grouped = groupByDate(sessions);
    const progress = progressForDate(exercise, grouped, "2026-01-05", 1);
    expect(progress.current).toBe(70);
    expect(progress.period).toBe("weekly");
  });
});

describe("streaks", () => {
  it("counts consecutive days that met the target", () => {
    const grouped = groupByDate([
      activity("2026-01-03", 2500),
      activity("2026-01-04", 2500),
      activity("2026-01-05", 2500)
    ]);
    expect(streakFor(discipline(), grouped, "2026-01-05", 1)).toEqual({ count: 3, unit: "day" });
  });

  it("stops at a missed day", () => {
    const grouped = groupByDate([activity("2026-01-03", 2500), activity("2026-01-05", 2500)]);
    expect(streakFor(discipline(), grouped, "2026-01-05", 1).count).toBe(1);
  });
});

describe("quit habits", () => {
  const coffee = discipline({
    id: "quit-coffee",
    name: "Quit coffee",
    tracking: "event",
    mode: "quit",
    startedOn: "2026-01-05",
    unit: "log",
    targetHistory: [{ effectiveFrom: "2026-01-05", amount: 1, period: "daily", unit: "log", daysPerWeek: null, mode: "quit" }]
  });

  it("counts a finished day with no log as clean and keeps today in progress", () => {
    const grouped = groupByDate([]);
    expect(quitDayStatus(coffee, grouped, "2026-01-04", "2026-01-08")).toBe("before");
    expect(quitDayStatus(coffee, grouped, "2026-01-07", "2026-01-08")).toBe("success");
    expect(quitDayStatus(coffee, grouped, "2026-01-08", "2026-01-08")).toBe("in_progress");
    expect(quitDayStatus(coffee, grouped, "2026-01-09", "2026-01-08")).toBe("future");
    const stats = quitStats(coffee, grouped, "2026-01-08");
    expect(stats.streak).toBe(3);
    expect(stats.cleanDays).toBe(3);
    expect(stats.slips).toBe(0);
    expect(progressForDate(coffee, grouped, "2026-01-08", 1, "2026-01-08").met).toBe(false);
  });

  it("breaks the run when a log is added, and restores it when that log is corrected", () => {
    const slipGrouped = groupByDate([activity("2026-01-07", 1, 9, "quit-coffee")]);
    expect(quitDayStatus(coffee, slipGrouped, "2026-01-07", "2026-01-08")).toBe("logged");
    expect(progressForDate(coffee, slipGrouped, "2026-01-07", 1, "2026-01-08").met).toBe(false);
    const broken = quitStats(coffee, slipGrouped, "2026-01-08");
    expect(broken.streak).toBe(0);
    expect(broken.bestStreak).toBe(2);
    expect(broken.slips).toBe(1);

    const corrected = quitStats(coffee, groupByDate([]), "2026-01-08");
    expect(corrected.streak).toBe(3);
    expect(corrected.slips).toBe(0);
  });

  it("breaks today's run when the habit is logged today", () => {
    const grouped = groupByDate([activity("2026-01-08", 1, 9, "quit-coffee")]);
    const stats = quitStats(coffee, grouped, "2026-01-08");
    expect(stats.todayStatus).toBe("logged");
    expect(stats.streak).toBe(0);
    expect(stats.bestStreak).toBe(3);
    expect(stats.cleanDays).toBe(3);
  });

  it("recalculates when a past log is added and excludes today while in progress", () => {
    expect(consistencyForRange(coffee, groupByDate([]), "2026-01-01", "2026-01-08", 1, "2026-01-08").pct).toBe(100);
    const withSlip = groupByDate([activity("2026-01-06", 1, 9, "quit-coffee")]);
    expect(quitStats(coffee, withSlip, "2026-01-08").bestStreak).toBe(1);
    expect(consistencyForRange(coffee, withSlip, "2026-01-01", "2026-01-08", 1, "2026-01-08")).toEqual({ met: 2, total: 3, pct: 67 });
  });

  it("counts five confirmed clean days from an earlier start, then drops to two after a past log on day three", () => {
    const earlier = discipline({
      ...coffee,
      startedOn: "2026-01-03",
      targetHistory: [{ ...coffee.targetHistory[0]!, effectiveFrom: "2026-01-03" }]
    });
    expect(quitStats(earlier, groupByDate([]), "2026-01-08").streak).toBe(5);
    const slip = groupByDate([activity("2026-01-05", 1, 9, "quit-coffee")]);
    const after = quitStats(earlier, slip, "2026-01-08");
    expect(after.streak).toBe(2);
    expect(quitDayStatus(earlier, slip, "2026-01-05", "2026-01-08")).toBe("logged");
    expect(quitDayStatus(earlier, slip, "2026-01-04", "2026-01-08")).toBe("success");
    expect(quitDayStatus(earlier, slip, "2026-01-02", "2026-01-08")).toBe("before");
  });

  it("shows a log added for a day before tracking began, and keeps other earlier days blank", () => {
    const grouped = groupByDate([activity("2026-01-02", 1, 9, "quit-coffee")]);
    expect(quitDayStatus(coffee, grouped, "2026-01-02", "2026-01-08")).toBe("logged");
    expect(quitDayStatus(coffee, grouped, "2026-01-03", "2026-01-08")).toBe("before");
    expect(quitStats(coffee, grouped, "2026-01-08").streak).toBe(3);
  });
});

describe("water, meals, reading and timers", () => {
  it("averages water across the requested range, including empty days", () => {
    const stats = waterStats([activity("2026-01-05", 1500), activity("2026-01-06", 2500)], 5);
    expect(stats.totalMl).toBe(4000);
    expect(stats.avgDailyMl).toBe(800);
    expect(stats.bestDayMl).toBe(2500);
  });

  it("measures gaps between meals on the same day", () => {
    const breakfast = { ...activity("2026-01-05", 1, 8), mealType: "breakfast" as const };
    const lunch = { ...activity("2026-01-05", 1, 13), mealType: "lunch" as const };
    const stats = mealStats([breakfast, lunch]);
    expect(stats.total).toBe(2);
    expect(stats.avgIntervalMinutes).toBe(300);
    expect(stats.daysWithMeals).toBe(1);
  });

  it("counts reading pages and sessions", () => {
    const session = { ...activity("2026-01-05", 30), bookId: "book-1", pagesRead: 30 };
    const stats = readingStats([session]);
    expect(stats.pages).toBe(30);
    expect(stats.sessions).toBe(1);
  });

  it("pairs a bedtime with the wake-up that follows it", () => {
    const bed = { ...activity("2026-01-05", 1, 23, "sleep"), tracking: "moment" as const };
    const wake = { ...activity("2026-01-06", 1, 7, "wake"), tracking: "moment" as const };
    const nights = buildSleepNights([bed], [wake]);
    expect(nights).toHaveLength(1);
    expect(nights[0]!.minutes).toBe(480);
    expect(nights[0]!.date).toBe("2026-01-06");

    const stats = sleepStats([bed], [wake]);
    expect(stats.nights).toBe(1);
    expect(stats.avgMinutes).toBe(480);
    expect(stats.lastNight?.wake).toBe(wake.occurredAt);
  });

  it("leaves out a wake-up with no bedtime before it", () => {
    const wake = { ...activity("2026-01-06", 1, 7, "wake"), tracking: "moment" as const };
    expect(buildSleepNights([], [wake])).toHaveLength(0);
  });

  it("totals timer minutes", () => {
    const first = { ...activity("2026-01-05", 0), tracking: "timer" as const, durationSec: 600 };
    const second = { ...activity("2026-01-06", 0), tracking: "timer" as const, durationSec: 1200 };
    const stats = timerStats([first, second]);
    expect(stats.totalMinutes).toBe(30);
    expect(stats.avgMinutes).toBe(15);
    expect(stats.sessions).toBe(2);
  });
});
