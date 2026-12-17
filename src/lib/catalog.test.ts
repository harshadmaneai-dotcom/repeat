import { describe, expect, it } from "vitest";
import { PREVIEW_VALUES, previewAmountText, previewValueFor, trackingLabel, UNIT_OPTIONS } from "./trackingCatalog";
import { iconName, searchDisciplineIcons } from "../components/ui/discipline-icon";

describe("tracking catalog", () => {
  it("gives every tracking type a label and example", () => {
    expect(trackingLabel("numeric")).toBe("Quantity");
    expect(UNIT_OPTIONS.numeric.map((unit) => unit.value)).toEqual(
      expect.arrayContaining(["pages", "reps", "ml", "min"])
    );
    expect(previewValueFor("pages")).toBe(7);
    expect(previewAmountText("numeric", "pages")).toBe("7 pages");
    expect(PREVIEW_VALUES.ml).toBe(250);
  });
});

describe("icon search", () => {
  it("finds quit-habit icons by name and alias", () => {
    expect(searchDisciplineIcons("cigarette")).toContain("smoking");
    expect(searchDisciplineIcons("quit smoking")).toContain("smoking");
    expect(searchDisciplineIcons("alcohol")).toEqual(expect.arrayContaining(["alcohol", "beer"]));
    expect(searchDisciplineIcons("soda")).toContain("sugary-drinks");
    expect(searchDisciplineIcons("snack")).toContain("snacks");
    expect(searchDisciplineIcons("phone")).toContain("screen-time");
    expect(searchDisciplineIcons("tea")).toContain("tea");
    expect(searchDisciplineIcons("coffee")).toContain("coffee");
  });

  it("returns a clear empty result and keeps readable names", () => {
    expect(searchDisciplineIcons("zzzz-no-icon")).toEqual([]);
    expect(iconName("screen-time")).toBe("Screen time");
    expect(iconName("coffee")).toBe("Coffee cup");
  });
});
