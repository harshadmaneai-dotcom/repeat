import { describe, expect, it } from "vitest";
import type { Discipline } from "./types";
import {
  allQuickLogGroups,
  allQuickLogItems,
  dailyTargetDisciplines,
  moveQuickLogItem,
  normalizeQuickLog,
  quickLogGroupOf,
  quickLogSettingsFor,
  reorderQuickLogItems,
  visibleQuickLogDisciplines,
  visibleQuickLogGroups
} from "./quickLog";

function discipline(id: string, overrides: Partial<Discipline> = {}): Discipline {
  return {
    id,
    name: id,
    description: "",
    icon: "target",
    color: "#7a2ff2",
    tracking: "numeric",
    kind: "custom",
    unit: "pages",
    targetHistory: [],
    enabled: true,
    sortOrder: 10,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    archivedAt: null,
    ...overrides
  };
}

describe("quick log shortcuts", () => {
  const list = [
    discipline("water", { sortOrder: 10 }),
    discipline("wake", { sortOrder: 20 }),
    discipline("meditation", { sortOrder: 30 }),
    discipline("reading", { sortOrder: 40 }),
    discipline("meals", { sortOrder: 50 }),
    discipline("hidden-habit", { sortOrder: 60 })
  ];

  it("keeps the old flat order as Daily Targets and omits wake and disabled items", () => {
    const prefs = normalizeQuickLog({ order: ["reading", "water", "missing"], hidden: ["hidden-habit"] });
    expect(prefs).toEqual({ daily: ["reading", "water", "missing"], track: [], hidden: ["hidden-habit"] });
    const ordered = allQuickLogItems(list, prefs);
    expect(ordered.map((item) => item.id)).toEqual(["reading", "water", "meditation", "meals", "hidden-habit"]);
    expect(ordered.some((item) => item.id === "wake")).toBe(false);
    expect(allQuickLogItems([...list, discipline("new-one", { sortOrder: 70 })], prefs).at(-1)?.id).toBe("new-one");
    expect(visibleQuickLogDisciplines(list, prefs).map((item) => item.id)).toEqual([
      "reading",
      "water",
      "meditation",
      "meals"
    ]);
  });

  it("splits groups, keeps each group's order, and hides only invisible shortcuts", () => {
    const prefs = quickLogSettingsFor(
      ["meditation", "reading", "water"],
      ["meals", "water"],
      ["reading"]
    );
    expect(prefs.track).toEqual(["meals", "water"]);
    expect(prefs.daily).toEqual(["meditation", "reading"]);
    const groups = allQuickLogGroups(list, prefs);
    expect(groups.daily.map((item) => item.id)).toEqual(["meditation", "reading", "hidden-habit"]);
    expect(groups.track.map((item) => item.id)).toEqual(["meals", "water"]);
    const visible = visibleQuickLogGroups(list, prefs);
    expect(visible.daily.map((item) => item.id)).toEqual(["meditation", "hidden-habit"]);
    expect(visible.track.map((item) => item.id)).toEqual(["meals", "water"]);
    expect(quickLogGroupOf(prefs, "water")).toBe("track");
    expect(quickLogGroupOf(prefs, "meditation")).toBe("daily");
  });

  it("keeps Just Track disciplines out of daily goal totals", () => {
    const prefs = quickLogSettingsFor(["meditation", "reading"], ["water", "meals"], []);
    const targets = dailyTargetDisciplines(list, prefs);
    expect(targets.map((item) => item.id)).not.toContain("water");
    expect(targets.map((item) => item.id)).not.toContain("meals");
    expect(targets.map((item) => item.id)).toContain("meditation");
  });

  it("retains preferences for disabled disciplines and ignores invalid data", () => {
    const prefs = normalizeQuickLog({ order: ["off", "off", 42], hidden: "bad" });
    expect(prefs).toEqual({ daily: ["off"], track: [], hidden: [] });
    const next = visibleQuickLogDisciplines([discipline("off", { enabled: false })], prefs);
    expect(next).toEqual([]);
    expect(prefs.daily).toEqual(["off"]);
  });

  it("moves and reorders items within a group without losing the list", () => {
    expect(moveQuickLogItem(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveQuickLogItem(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(reorderQuickLogItems(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(reorderQuickLogItems(["a", "b", "c"], "a", "missing")).toEqual(["a", "b", "c"]);
  });
});
