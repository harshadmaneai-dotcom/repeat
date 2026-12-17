import { describe, expect, it } from "vitest";
import type { Discipline } from "./types";
import {
  allQuickLogItems,
  moveQuickLogItem,
  normalizeQuickLog,
  reorderQuickLogItems,
  visibleQuickLogDisciplines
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
    discipline("meals", { sortOrder: 30 }),
    discipline("reading", { sortOrder: 40 }),
    discipline("hidden-habit", { sortOrder: 50 })
  ];

  it("uses the saved order, then new eligible disciplines, and omits wake and disabled items", () => {
    const prefs = normalizeQuickLog({ order: ["reading", "water", "missing"], hidden: ["hidden-habit"] });
    const ordered = allQuickLogItems(list, prefs);
    expect(ordered.map((item) => item.id)).toEqual(["reading", "water", "meals", "hidden-habit"]);
    expect(ordered.some((item) => item.id === "wake")).toBe(false);
    expect(allQuickLogItems([...list, discipline("new-one", { sortOrder: 60 })], prefs).at(-1)?.id).toBe("new-one");
    expect(visibleQuickLogDisciplines(list, prefs).map((item) => item.id)).toEqual(["reading", "water", "meals"]);
  });

  it("retains preferences for disabled disciplines and ignores invalid data", () => {
    const prefs = normalizeQuickLog({ order: ["off", "off", 42], hidden: "bad" });
    expect(prefs).toEqual({ order: ["off"], hidden: [] });
    const next = visibleQuickLogDisciplines([discipline("off", { enabled: false })], prefs);
    expect(next).toEqual([]);
    expect(prefs.order).toEqual(["off"]);
  });

  it("moves and reorders items without losing the list", () => {
    expect(moveQuickLogItem(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveQuickLogItem(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(reorderQuickLogItems(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(reorderQuickLogItems(["a", "b", "c"], "a", "missing")).toEqual(["a", "b", "c"]);
  });
});
