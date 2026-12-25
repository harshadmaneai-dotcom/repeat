import { describe, expect, it } from "vitest";
import { makeNote, normalizeNotes } from "./notes";

describe("quick notes", () => {
  it("normalizes saved notes and drops empty or duplicate entries", () => {
    const created = "2026-12-25T08:00:00.000Z";
    expect(
      normalizeNotes([
        { id: "a", text: "  Buy milk  ", createdAt: created },
        { id: "a", text: "Duplicate" },
        { id: "b", text: "   " },
        null
      ])
    ).toEqual([{ id: "a", text: "Buy milk", createdAt: created }]);
    expect(normalizeNotes({ bad: true })).toEqual([]);
  });

  it("saves a short note and rejects blank text", () => {
    expect(makeNote("n1", "  Call the dentist  ", "2026-12-25T08:00:00.000Z")).toEqual({
      id: "n1",
      text: "Call the dentist",
      createdAt: "2026-12-25T08:00:00.000Z"
    });
    expect(makeNote("n2", "   ", "2026-12-25T08:00:00.000Z")).toBeNull();
  });
});
