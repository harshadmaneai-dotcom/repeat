import { describe, expect, it } from "vitest";
import type { ActiveTimer, Discipline } from "./types";
import {
  sleepNotificationFor,
  sleepNotificationKey,
  timerElapsedAt,
  timerNotificationFor,
  timerNotificationKey
} from "./sessionNotifications";
import { pathFromKivoUrl } from "./deepLink";

const now = new Date("2026-12-17T12:00:00.000Z").getTime();

function discipline(overrides: Partial<Discipline> = {}): Discipline {
  return {
    id: "work-session",
    name: "Work session",
    description: "",
    icon: "timer",
    color: "#7a2ff2",
    tracking: "timer",
    kind: "custom",
    unit: "min",
    targetHistory: [{ effectiveFrom: "1970-01-01", amount: 25, period: "daily", unit: "min", daysPerWeek: null }],
    enabled: true,
    sortOrder: 100,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    archivedAt: null,
    ...overrides
  };
}

function timer(overrides: Partial<ActiveTimer> = {}): ActiveTimer {
  return {
    id: "active",
    disciplineId: "meditation",
    sessionStartedAt: new Date(now - 3 * 60 * 1000).toISOString(),
    runStartedAt: new Date(now - 3 * 60 * 1000).toISOString(),
    accumulatedMs: 0,
    state: "running",
    pausedAt: null,
    updatedAt: new Date(now - 3 * 60 * 1000).toISOString(),
    targetSeconds: 15 * 60,
    alertedAt: null,
    ...overrides
  };
}

describe("timer notification", () => {
  it("shows a countdown with an alarm for a running meditation timer", () => {
    const result = timerNotificationFor(timer(), discipline({ id: "meditation", name: "Meditation" }), true, now);
    expect(result?.kind).toBe("countdown");
    expect(result?.title).toBe("Meditation");
    expect(result?.remainingMs).toBe(12 * 60 * 1000);
    expect(result?.alarm).toBe(true);
    expect(result?.endAtMs).toBe(now + 12 * 60 * 1000);
    expect(result?.openPath).toBe("/meditation");
    expect(result?.runStartedAtMs).toBe(now - 3 * 60 * 1000);
  });

  it("keeps the countdown frozen and drops the alarm while paused", () => {
    const paused = timer({ state: "paused", accumulatedMs: 3 * 60 * 1000, pausedAt: new Date(now).toISOString() });
    const result = timerNotificationFor(paused, discipline({ id: "meditation", name: "Meditation" }), true, now + 60_000);
    expect(result?.kind).toBe("countdown");
    expect(result?.paused).toBe(true);
    expect(result?.remainingMs).toBe(12 * 60 * 1000);
    expect(result?.alarm).toBe(false);
    expect(result?.endAtMs).toBeNull();
    expect(result?.runStartedAtMs).toBeNull();
    expect(timerNotificationKey(result)).not.toBe(timerNotificationKey(timerNotificationFor(timer(), discipline({ id: "meditation", name: "Meditation" }), true, now)));
  });

  it("clears the notification when the countdown reaches zero", () => {
    const finished = timer({ runStartedAt: new Date(now - 16 * 60 * 1000).toISOString() });
    expect(timerNotificationFor(finished, discipline({ id: "meditation", name: "Meditation" }), true, now)).toBeNull();
  });

  it("shows elapsed time counting up for an open session", () => {
    const work = timer({ disciplineId: "work-session", targetSeconds: null, runStartedAt: new Date(now - 25 * 60 * 1000).toISOString() });
    const result = timerNotificationFor(work, discipline(), true, now);
    expect(result?.kind).toBe("elapsed");
    expect(result?.title).toBe("Work session");
    expect(result?.elapsedMs).toBe(25 * 60 * 1000);
    expect(result?.alarm).toBe(false);
    expect(result?.openPath).toBe("/discipline/work-session");
    expect(timerElapsedAt(work, now)).toBe(25 * 60 * 1000);
  });

  it("keeps elapsed time frozen when a work session is paused", () => {
    const paused = timer({
      disciplineId: "work-session",
      targetSeconds: null,
      state: "paused",
      accumulatedMs: 25 * 60 * 1000,
      pausedAt: new Date(now).toISOString()
    });
    const result = timerNotificationFor(paused, discipline(), true, now + 60_000);
    expect(result?.kind).toBe("elapsed");
    expect(result?.paused).toBe(true);
    expect(result?.elapsedMs).toBe(25 * 60 * 1000);
    expect(result?.runStartedAtMs).toBeNull();
  });

  it("does not schedule an alarm when timer alerts are off", () => {
    const result = timerNotificationFor(timer(), discipline({ id: "meditation", name: "Meditation" }), false, now);
    expect(result?.alarm).toBe(false);
  });
});

describe("sleep notification", () => {
  it("tracks the bedtime start time and opens the sleep page", () => {
    const result = sleepNotificationFor({ id: "active", startedAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString() });
    expect(result).toEqual({ active: true, startedAtMs: now, openPath: "/sleep" });
    expect(sleepNotificationKey(result)).toBe(`sleep|${now}|/sleep`);
    expect(sleepNotificationFor(null)).toBeNull();
  });
});

describe("notification deep links", () => {
  it("reads the session path from a kivo link", () => {
    expect(pathFromKivoUrl("kivo://open?path=%2Fdiscipline%2Fwork-session")).toBe("/discipline/work-session");
    expect(pathFromKivoUrl("kivo://open?path=%2Fsleep")).toBe("/sleep");
    expect(pathFromKivoUrl("kivo://meditation/session")).toBe("/meditation");
  });

  it("rejects links that are not safe in-app paths", () => {
    expect(pathFromKivoUrl("kivo://open?path=https%3A%2F%2Fevil.test")).toBeNull();
    expect(pathFromKivoUrl("kivo://open?path=%2F%2Fevil.test")).toBeNull();
    expect(pathFromKivoUrl("https://example.com")).toBeNull();
    expect(pathFromKivoUrl(null)).toBeNull();
  });
});
