import { describe, expect, it } from "vitest";
import { computeKeyboardViewport, revealFieldDelta, revealLineDelta } from "./keyboard";

describe("keyboard viewport", () => {
  it("uses the shrunken visual height when Android already resized the WebView", () => {
    const metrics = computeKeyboardViewport({
      visualHeight: 500,
      visualTop: 0,
      innerHeight: 500,
      baselineHeight: 800,
      nativeInset: 300
    });
    expect(metrics.keyboardOpen).toBe(true);
    expect(metrics.inset).toBe(300);
    expect(metrics.height).toBe(500);
  });

  it("subtracts the native inset when the layout did not shrink", () => {
    const metrics = computeKeyboardViewport({
      visualHeight: 800,
      visualTop: 0,
      innerHeight: 800,
      baselineHeight: 800,
      nativeInset: 320
    });
    expect(metrics.keyboardOpen).toBe(true);
    expect(metrics.height).toBe(480);
  });

  it("keeps the browser visual viewport offset when the keyboard opens", () => {
    const metrics = computeKeyboardViewport({
      visualHeight: 470,
      visualTop: 24,
      innerHeight: 800,
      baselineHeight: 800,
      nativeInset: 0
    });
    expect(metrics.keyboardOpen).toBe(true);
    expect(metrics.top).toBe(24);
    expect(metrics.height).toBe(470);
  });

  it("treats a high visual viewport as closed", () => {
    const metrics = computeKeyboardViewport({
      visualHeight: 800,
      visualTop: 0,
      innerHeight: 800,
      baselineHeight: 800,
      nativeInset: 0
    });
    expect(metrics.keyboardOpen).toBe(false);
    expect(metrics.inset).toBe(0);
    expect(metrics.height).toBe(800);
  });
});

describe("modal scroll reveal", () => {
  const area = { top: 100, bottom: 500 };

  it("leaves a field alone when it is already visible", () => {
    expect(revealFieldDelta({ top: 160, bottom: 220 }, area)).toBe(0);
  });

  it("scrolls down when a field is below the visible body", () => {
    expect(revealFieldDelta({ top: 520, bottom: 580 }, area)).toBe(96);
  });

  it("scrolls up when a field is above the visible body", () => {
    expect(revealFieldDelta({ top: 40, bottom: 90 }, area)).toBe(-76);
  });

  it("keeps the current multiline caret line inside the body", () => {
    expect(revealLineDelta({ top: 108, bottom: 130 }, area)).toBe(-8);
    expect(revealLineDelta({ top: 488, bottom: 510 }, area)).toBe(26);
    expect(revealLineDelta({ top: 220, bottom: 242 }, area)).toBe(0);
  });
});
