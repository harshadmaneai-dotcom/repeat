import { describe, expect, it } from "vitest";
import {
  describeLength,
  formatCountdown,
  sessionFinished,
  sessionNeedsAlert,
  sessionRemainingMs,
  sessionRingProgress,
  timerPlan
} from "./sessionTimer";

const running = (elapsedMs: number, alertedAt: string | null = null) => ({
  elapsedMs,
  targetSeconds: 600,
  alertedAt
});

describe("session countdown", () => {
  it("counts down from the chosen length", () => {
    expect(sessionRemainingMs(running(0))).toBe(600_000);
    expect(sessionRemainingMs(running(90_000))).toBe(510_000);
    expect(sessionRemainingMs(running(600_000))).toBe(0);
    expect(sessionRemainingMs(running(900_000))).toBe(0);
  });

  it("has no countdown when the session is open ended", () => {
    expect(sessionRemainingMs({ elapsedMs: 5_000, targetSeconds: null, alertedAt: null })).toBeNull();
    expect(sessionFinished({ elapsedMs: 5_000, targetSeconds: null, alertedAt: null })).toBe(false);
  });

  it("fills the ring as the session runs down", () => {
    expect(sessionRingProgress(running(0))).toBe(0);
    expect(sessionRingProgress(running(300_000))).toBeCloseTo(0.5);
    expect(sessionRingProgress(running(900_000))).toBe(1);
  });

  it("asks for the alert once, and never again for the same session", () => {
    expect(sessionNeedsAlert(running(0))).toBe(false);
    expect(sessionNeedsAlert(running(600_000))).toBe(true);
    expect(sessionNeedsAlert(running(600_000, new Date().toISOString()))).toBe(false);
  });

  it("formats the time left", () => {
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(1_000)).toBe("00:01");
    expect(formatCountdown(599_400)).toBe("10:00");
    expect(formatCountdown(3_600_000)).toBe("1:00:00");
  });

  it("counts a seconds-long session down one tick at a time", () => {
    const tenSecond = { elapsedMs: 0, targetSeconds: 10, alertedAt: null };
    expect(formatCountdown(sessionRemainingMs(tenSecond)!)).toBe("00:10");
    expect(formatCountdown(sessionRemainingMs({ ...tenSecond, elapsedMs: 1_000 })!)).toBe("00:09");
    expect(formatCountdown(sessionRemainingMs({ ...tenSecond, elapsedMs: 9_200 })!)).toBe("00:01");
    expect(formatCountdown(sessionRemainingMs({ ...tenSecond, elapsedMs: 10_000 })!)).toBe("00:00");
    expect(sessionNeedsAlert({ ...tenSecond, elapsedMs: 10_000 })).toBe(true);
  });

  it("stays correct when the app returns after the end time", () => {
    // A 20 minute session started at 10:00 and reopened at 10:31.
    const startedAt = new Date(2026, 11, 13, 10, 0, 0, 0).getTime();
    const reappearedAt = new Date(2026, 11, 13, 10, 31, 0, 0).getTime();
    const clock = { elapsedMs: reappearedAt - startedAt, targetSeconds: 1200, alertedAt: null };
    expect(sessionRemainingMs(clock)).toBe(0);
    expect(sessionNeedsAlert(clock)).toBe(true);
    expect(formatCountdown(sessionRemainingMs(clock)!)).toBe("00:00");
  });

  it("describes a length in words", () => {
    expect(describeLength(1200)).toBe("20 min");
    expect(describeLength(10)).toBe("10 sec");
    expect(describeLength(90)).toBe("1 min 30 sec");
  });
});

describe("notification and alarm plan", () => {
  const endsAt = 1_000_000;

  it("shows the countdown and arms one alarm while running", () => {
    expect(timerPlan({ present: true, state: "running", remainingMs: 60_000, endsAtMs: endsAt, alerts: true })).toEqual({
      countdown: true,
      paused: false,
      alarm: true,
      endsAtMs: endsAt,
      remainingMs: 60_000
    });
  });

  it("keeps the countdown but drops the alarm while paused", () => {
    expect(timerPlan({ present: true, state: "paused", remainingMs: 42_000, endsAtMs: endsAt, alerts: true })).toEqual({
      countdown: true,
      paused: true,
      alarm: false,
      endsAtMs: null,
      remainingMs: 42_000
    });
  });

  it("arms no alarm when sound and vibration are off", () => {
    expect(timerPlan({ present: true, state: "running", remainingMs: 60_000, endsAtMs: endsAt, alerts: false }).alarm).toBe(false);
  });

  it("clears everything when there is no timer, no length, or no time left", () => {
    expect(timerPlan({ present: false, state: "running", remainingMs: null, endsAtMs: null, alerts: true })).toEqual({
      countdown: false,
      paused: false,
      alarm: false,
      endsAtMs: null,
      remainingMs: 0
    });
    expect(timerPlan({ present: true, state: "running", remainingMs: null, endsAtMs: null, alerts: true }).countdown).toBe(false);
    expect(timerPlan({ present: true, state: "running", remainingMs: 0, endsAtMs: endsAt, alerts: true }).alarm).toBe(false);
  });
});
