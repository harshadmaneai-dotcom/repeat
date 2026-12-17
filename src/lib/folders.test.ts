import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import {
  createActivity,
  createDiscipline,
  createDisciplineFolder,
  deleteDisciplineFolder,
  setDisciplineEnabled,
  setDisciplineFolder,
  setSetting,
  updateDiscipline,
  updateDisciplineFolder
} from "./repo";
import { groupByDate, progressForDate, quitStats } from "./stats";
import { todayKey } from "./date";

const disciplineInput = (overrides: Partial<Parameters<typeof createDiscipline>[0]> = {}) => ({
  name: "Reading",
  description: "",
  icon: "book-open",
  color: "#4d8df7",
  tracking: "numeric" as const,
  unit: "pages",
  amount: 10,
  period: "daily" as const,
  daysPerWeek: null,
  ...overrides
});

beforeEach(async () => {
  await db.open();
  await db.activities.clear();
  await db.disciplines.clear();
  await db.disciplineFolders.clear();
});

afterAll(async () => {
  await db.close();
});

describe("discipline folders", () => {
  it("creates, renames and reorders folders", async () => {
    const health = await createDisciplineFolder("Health");
    const learning = await createDisciplineFolder("Learning");
    expect((await updateDisciplineFolder(health.id, "Body")).name).toBe("Body");
    await expect(createDisciplineFolder("learning")).rejects.toThrow(/already exists/i);
    const folder = await createDisciplineFolder("Habits to Quit");
    expect(folder.sortOrder).toBeGreaterThan(learning.sortOrder);
  });

  it("moves a discipline without touching its logs, targets or streak", async () => {
    const health = await createDisciplineFolder("Health");
    const reading = await createDiscipline({ ...disciplineInput(), folderId: health.id });
    const activity = await createActivity({ disciplineId: reading.id, value: 7, occurredAt: new Date() });
    const before = await db.activities.toArray();
    const moved = await updateDiscipline(reading.id, { ...disciplineInput(), folderId: null });
    expect(moved.folderId).toBeNull();
    expect(moved.targetHistory).toEqual(reading.targetHistory);
    expect(await db.activities.toArray()).toEqual(before);
    await setDisciplineFolder(reading.id, health.id);
    expect((await db.disciplines.get(reading.id))?.folderId).toBe(health.id);
    expect((await db.activities.get(activity.id))?.disciplineId).toBe(reading.id);
  });

  it("moves between folders and into a new folder without touching other data", async () => {
    const health = await createDisciplineFolder("Health");
    const learning = await createDisciplineFolder("Learning");
    const reading = await createDiscipline({
      ...disciplineInput({ amount: 12, unit: "pages" }),
      folderId: health.id
    });
    await setDisciplineEnabled(reading.id, false);
    const activity = await createActivity({ disciplineId: reading.id, value: 7, occurredAt: new Date() });
    const quickLog = { order: [reading.id, "water"], hidden: ["meals"] };
    await setSetting("quickLog", quickLog);
    const before = (await db.disciplines.get(reading.id))!;
    const beforeActivities = await db.activities.toArray();
    const beforeQuickLog = await db.settings.get("quickLog");

    await setDisciplineFolder(reading.id, learning.id);
    const between = (await db.disciplines.get(reading.id))!;
    expect(between.folderId).toBe(learning.id);
    expect({ ...between, folderId: before.folderId, updatedAt: before.updatedAt }).toEqual(before);
    expect(await db.activities.get(activity.id)).toBeDefined();
    expect(await db.activities.toArray()).toEqual(beforeActivities);
    expect(await db.settings.get("quickLog")).toEqual(beforeQuickLog);

    const created = await createDisciplineFolder("Reading List");
    await setDisciplineFolder(reading.id, created.id);
    expect((await db.disciplines.get(reading.id))?.folderId).toBe(created.id);

    await setDisciplineFolder(reading.id, null);
    const cleared = (await db.disciplines.get(reading.id))!;
    expect(cleared.folderId).toBeNull();
    expect(cleared.enabled).toBe(false);
    expect(cleared.targetHistory).toEqual(before.targetHistory);
    expect(cleared.sortOrder).toBe(before.sortOrder);
    expect(await db.activities.toArray()).toEqual(beforeActivities);
    expect(await db.settings.get("quickLog")).toEqual(beforeQuickLog);
  });

  it("deleting a folder only clears membership", async () => {
    const folder = await createDisciplineFolder("Habits to Quit");
    const quitting = await createDiscipline({
      ...disciplineInput({ name: "Quit coffee", tracking: "event", unit: "log", amount: 1 }),
      mode: "quit",
      folderId: folder.id
    });
    const reading = await createDiscipline({ ...disciplineInput(), folderId: folder.id });
    const log = await createActivity({ disciplineId: quitting.id, value: 1, unit: "log", occurredAt: new Date() });
    const pages = await createActivity({ disciplineId: reading.id, value: 7, unit: "pages", occurredAt: new Date() });
    await deleteDisciplineFolder(folder.id);
    expect(await db.disciplineFolders.get(folder.id)).toBeUndefined();
    expect((await db.disciplines.get(quitting.id))?.folderId).toBeNull();
    expect((await db.disciplines.get(reading.id))?.folderId).toBeNull();
    expect(await db.activities.get(log.id)).toBeDefined();
    expect(await db.activities.get(pages.id)).toBeDefined();
  });
});

describe("folder progress uses each discipline's own rules", () => {
  it("shows pages for Reading and clean days for Quit Coffee", async () => {
    const folder = await createDisciplineFolder("Health");
    const reading = await createDiscipline({ ...disciplineInput({ amount: 10, unit: "pages" }), folderId: folder.id });
    const coffee = await createDiscipline({
      ...disciplineInput({ name: "Quit coffee", tracking: "event", unit: "log", amount: 1 }),
      mode: "quit",
      folderId: folder.id
    });
    const today = todayKey();
    await createActivity({ disciplineId: reading.id, value: 7, unit: "pages", occurredAt: new Date() });
    const members = (await db.disciplines.toArray()).filter((item) => item.folderId === folder.id);
    const grouped = groupByDate(await db.activities.toArray());
    expect(members.map((item) => item.name).sort()).toEqual(["Quit coffee", "Reading"]);

    const readingProgress = progressForDate(reading, grouped, today, 1, today);
    expect(readingProgress.current).toBe(7);
    expect(readingProgress.unit).toBe("pages");

    const quit = quitStats(coffee, grouped, today);
    expect(quit.slips).toBe(0);
    expect(quit.todayStatus).toBe("in_progress");
    expect(progressForDate(coffee, grouped, today, 1, today).targetLabel).toBe("Day without coffee");
  });
});
