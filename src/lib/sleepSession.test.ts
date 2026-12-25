import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import {
  cancelSleepSession,
  finishSleepSession,
  getActiveSleep,
  startSleepSession
} from "./repo";
import { buildSleepNights, sleepStats } from "./stats";
import { ValidationError } from "./validation";

beforeEach(async () => {
  await db.open();
  await db.activities.clear();
  await db.activeSleep.clear();
});

afterAll(async () => {
  await db.close();
});

describe("sleep tracking session", () => {
  it("saves bedtime, wake-up and total duration as one entry across midnight", async () => {
    const bed = new Date(2026, 11, 16, 23, 20, 0);
    const wake = new Date(2026, 11, 17, 6, 50, 0);
    const session = await startSleepSession(bed);
    expect(session.startedAt).toBe(bed.toISOString());
    expect((await getActiveSleep())?.startedAt).toBe(bed.toISOString());

    const activity = await finishSleepSession(wake);
    expect(activity.disciplineId).toBe("sleep");
    expect(activity.occurredAt).toBe(bed.toISOString());
    expect(activity.endedAt).toBe(wake.toISOString());
    expect(activity.durationSec).toBe(7 * 3600 + 30 * 60);
    // Counted on the local wake-up date, not the bedtime date.
    expect(activity.localDate).toBe("2026-12-17");
    expect(await getActiveSleep()).toBeUndefined();
    expect(await db.activities.count()).toBe(1);

    const nights = buildSleepNights([activity], []);
    expect(nights).toHaveLength(1);
    expect(nights[0]).toMatchObject({ date: "2026-12-17", bed: bed.toISOString(), wake: wake.toISOString(), minutes: 450 });
    const stats = sleepStats([activity], []);
    expect(stats.nights).toBe(1);
    expect(stats.avgMinutes).toBe(450);
    expect(stats.lastNight?.wake).toBe(wake.toISOString());
  });

  it("counts an after-midnight bedtime on the same Tuesday wake-up date", async () => {
    const bed = new Date(2026, 11, 22, 0, 30, 0);
    const wake = new Date(2026, 11, 22, 8, 0, 0);
    await startSleepSession(bed);
    const activity = await finishSleepSession(wake);
    expect(activity.localDate).toBe("2026-12-22");
    expect(activity.durationSec).toBe(7 * 3600 + 30 * 60);
    expect(buildSleepNights([activity], [])[0]).toMatchObject({ date: "2026-12-22", minutes: 450 });
  });

  it("rejects a wake-up time before bedtime or in the future", async () => {
    await startSleepSession(new Date(Date.now() - 60 * 60 * 1000));
    await expect(finishSleepSession(new Date(Date.now() - 2 * 60 * 60 * 1000))).rejects.toBeInstanceOf(ValidationError);
    await expect(finishSleepSession(new Date(Date.now() + 10 * 60 * 1000))).rejects.toBeInstanceOf(ValidationError);
    expect(await getActiveSleep()).toBeDefined();
  });

  it("prevents two bedtime sessions and can cancel without saving", async () => {
    await startSleepSession(new Date(Date.now() - 60 * 1000));
    await expect(startSleepSession()).rejects.toBeInstanceOf(ValidationError);
    await cancelSleepSession();
    expect(await getActiveSleep()).toBeUndefined();
    expect(await db.activities.count()).toBe(0);
    await expect(finishSleepSession()).rejects.toBeInstanceOf(ValidationError);
  });
});
