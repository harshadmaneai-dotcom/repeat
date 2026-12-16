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

describe("quit habits", () => {
  it("creates a quit discipline in log-only shape and keeps it on edit", async () => {
    const custom = await createDiscipline({
      name: "Quit coffee",
      description: "No coffee",
      icon: "cup-soda",
      color: "#f26f4a",
      tracking: "numeric",
      unit: "cups",
      amount: 2,
      period: "weekly",
      daysPerWeek: 3,
      mode: "quit"
    });
    expect(custom.mode).toBe("quit");
    expect(custom.tracking).toBe("event");
    expect(custom.unit).toBe("log");
    expect(custom.startedOn).toBe(todayKey());
    expect(custom.targetHistory[0]).toMatchObject({ effectiveFrom: todayKey(), amount: 1, period: "daily", mode: "quit" });
    const updated = await updateDiscipline(custom.id, {
      name: "Quit coffee and tea",
      description: "Both",
      icon: custom.icon,
      color: custom.color,
      tracking: "numeric",
      unit: "cups",
      amount: 5,
      period: "daily",
      daysPerWeek: null
    });
    expect(updated.mode).toBe("quit");
    expect(updated.targetHistory).toEqual(custom.targetHistory);
    await db.disciplines.delete(custom.id);
  });

  it("accepts an earlier start date and keeps the quit revision in step", async () => {
    const earlier = await createDiscipline({
      name: "Quit coffee",
      description: "",
      icon: "cup-soda",
      color: "#f26f4a",
      tracking: "numeric",
      unit: "cups",
      amount: 1,
      period: "daily",
      daysPerWeek: null,
      mode: "quit",
      startedOn: "2026-01-03"
    });
    expect(earlier.startedOn).toBe("2026-01-03");
    expect(earlier.targetHistory[0]).toMatchObject({ effectiveFrom: "2026-01-03", mode: "quit" });
    const moved = await updateDiscipline(earlier.id, {
      name: earlier.name,
      description: earlier.description,
      icon: earlier.icon,
      color: earlier.color,
      tracking: earlier.tracking,
      unit: earlier.unit,
      amount: 1,
      period: "daily",
      daysPerWeek: null,
      startedOn: "2026-01-01"
    });
    expect(moved.startedOn).toBe("2026-01-01");
    expect(moved.targetHistory.find((revision) => revision.mode === "quit")?.effectiveFrom).toBe("2026-01-01");
    await expect(
      createDiscipline({
        name: "Quit tea",
        description: "",
        icon: "cup-soda",
        color: "#f26f4a",
        tracking: "numeric",
        unit: "cups",
        amount: 1,
        period: "daily",
        daysPerWeek: null,
        mode: "quit",
        startedOn: "2999-01-01"
      })
    ).rejects.toBeInstanceOf(ValidationError);
    await db.disciplines.delete(earlier.id);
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
