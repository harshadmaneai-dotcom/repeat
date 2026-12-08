import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { RepeatDatabase, SEED_PRESETS, db } from "./db";
import {
  createActivity,
  createDiscipline,
  pauseTimer,
  resumeTimer,
  saveTimerSession,
  startTimer,
  timerElapsedMs,
  updateDiscipline
} from "./repo";
import { ValidationError } from "./validation";
import { todayKey } from "./date";

beforeEach(async () => {
  await db.open();
  await db.activities.clear();
  await db.activeTimers.clear();
});

afterAll(async () => {
  await db.close();
});

describe("database seed", () => {
  it("creates the built-in disciplines and cup presets on first open", async () => {
    const fresh = new RepeatDatabase(`repeat-seed-${Date.now()}`);
    await fresh.open();
    const disciplines = await fresh.disciplines.toArray();
    const presets = await fresh.waterPresets.toArray();
    expect(disciplines.map((discipline) => discipline.id).sort()).toEqual(
      ["exercise", "meals", "meditation", "reading", "sleep", "wake", "water"]
    );
    expect(presets.map((preset) => preset.amountMl).sort((a, b) => a - b)).toEqual([150, 250, 500]);
    expect(presets.length).toBe(SEED_PRESETS.length);
    await fresh.delete();
  });
});

describe("activities", () => {
  it("buckets the activity by local date rather than UTC date", async () => {
    const lateEvening = new Date(2026, 0, 5, 23, 30);
    const activity = await createActivity({ disciplineId: "water", value: 250, occurredAt: lateEvening });
    expect(activity.localDate).toBe("2026-01-05");
    expect(activity.unit).toBe("ml");
  });

  it("rejects a negative amount and a future timestamp", async () => {
    await expect(createActivity({ disciplineId: "water", value: -1 })).rejects.toBeInstanceOf(ValidationError);
    await expect(
      createActivity({ disciplineId: "water", value: 100, occurredAt: new Date(Date.now() + 10 * 60 * 1000) })
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("target history", () => {
  it("appends a revision effective today instead of rewriting the past", async () => {
    const custom = await createDiscipline({
      name: "Journaling",
      description: "One page",
      icon: "notebook-pen",
      color: "#a78bfa",
      tracking: "numeric",
      unit: "pages",
      amount: 1,
      period: "daily",
      daysPerWeek: null
    });
    const updated = await updateDiscipline(custom.id, {
      name: custom.name,
      description: custom.description,
      icon: custom.icon,
      color: custom.color,
      tracking: custom.tracking,
      unit: custom.unit,
      amount: 3,
      period: "daily",
      daysPerWeek: null
    });
    expect(updated.targetHistory).toHaveLength(2);
    expect(updated.targetHistory[0]!.amount).toBe(1);
    expect(updated.targetHistory[1]).toMatchObject({ amount: 3, effectiveFrom: todayKey() });
  });
});

describe("timer", () => {
  it("persists pause time and saves a session from the original start", async () => {
    const timer = await startTimer("meditation");
    expect(timer.state).toBe("running");
    expect(timerElapsedMs(timer, Date.now() + 2000)).toBeGreaterThanOrEqual(2000);

    const paused = await pauseTimer();
    expect(paused?.state).toBe("paused");
    expect(paused?.accumulatedMs).toBeGreaterThanOrEqual(0);

    const resumed = await resumeTimer();
    expect(resumed?.state).toBe("running");
    expect(resumed?.runStartedAt).not.toBe(paused?.runStartedAt);

    const activity = await saveTimerSession(resumed!);
    expect(activity.tracking).toBe("timer");
    expect(activity.localDate).toBe(todayKey());
    expect(await db.activeTimers.count()).toBe(0);
  });
});
