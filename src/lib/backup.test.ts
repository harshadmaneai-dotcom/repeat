import "fake-indexeddb/auto";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { importBackup, validateBackup } from "./backup";

const oldBackup = {
  app: "repeat",
  schemaVersion: 1,
  appVersion: "1.0.17",
  exportedAt: "2026-12-01T00:00:00.000Z",
  data: {
    disciplines: [
      {
        id: "reading",
        name: "Reading",
        description: "",
        icon: "book-open",
        color: "#4d8df7",
        tracking: "numeric",
        kind: "builtin",
        unit: "pages",
        targetHistory: [{ effectiveFrom: "1970-01-01", amount: 20, period: "daily", unit: "pages", daysPerWeek: null }],
        enabled: true,
        sortOrder: 10,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        archivedAt: null
      }
    ],
    activities: [],
    waterPresets: [],
    books: [],
    chapters: [],
    settings: []
  }
};

afterAll(async () => {
  await db.close();
});

describe("backup folders", () => {
  it("accepts a backup made before folders existed", () => {
    expect(validateBackup(oldBackup).data.disciplines).toHaveLength(1);
    expect(() => validateBackup({ ...oldBackup, data: { ...oldBackup.data, disciplineFolders: "bad" } })).toThrow(/folder list/i);
  });

  it("imports an old backup without folders and clears membership on replace", async () => {
    await db.open();
    const file = new File([JSON.stringify(oldBackup)], "old-backup.json", { type: "application/json" });
    const result = await importBackup(file, "merge");
    expect(result.disciplines).toBe(1);
    expect((await db.disciplines.get("reading"))?.folderId).toBeUndefined();
  });
});
