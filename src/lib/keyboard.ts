import { useEffect, useState } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export interface KeyboardViewport {
  top: number;
  height: number;
  inset: number;
  keyboardOpen: boolean;
}

export interface ViewportInput {
  visualHeight: number;
  visualTop: number;
  innerHeight: number;
  baselineHeight: number;
  nativeInset: number;
}

const DEFAULT_VIEWPORT: KeyboardViewport = {
  top: 0,
  height: typeof window === "undefined" ? 800 : window.innerHeight,
  inset: 0,
  keyboardOpen: false
};

/**
 * Combines the native IME inset with the browser visual viewport.
 * Native padding already shrinks the WebView on Android 15, so the inset is only
 * subtracted when the layout did not shrink.
 */
export function computeKeyboardViewport(input: ViewportInput): KeyboardViewport {
  const visualHeight = Math.max(0, input.visualHeight);
  const visualTop = Math.max(0, input.visualTop);
  const innerHeight = Math.max(0, input.innerHeight);
  const visualInset = Math.max(0, innerHeight - visualHeight);
  const layoutShrunk = input.baselineHeight - innerHeight > 80;
  const inset = Math.max(0, input.nativeInset, visualInset);
  const keyboardOpen = inset > 120;

  let height = visualHeight;
  if (keyboardOpen && input.nativeInset > 0 && !layoutShrunk && visualInset < 80) {
    // Safety net for an Android build where the root padding was not applied.
    height = Math.max(160, innerHeight - input.nativeInset);
  }

  return { top: visualTop, height: Math.max(160, height), inset, keyboardOpen };
}

interface ElementBox {
  top: number;
  bottom: number;
}

/** Pixels to add to scrollTop so a whole field stays inside the scroll body. */
export function revealFieldDelta(
  field: ElementBox,
  area: ElementBox,
  margin = 16
): number {
  if (field.top < area.top + margin) return field.top - (area.top + margin);
  if (field.bottom > area.bottom - margin) return field.bottom - (area.bottom - margin);
  return 0;
}

/** Pixels to add to scrollTop so the current caret line stays inside the scroll body. */
export function revealLineDelta(
  line: ElementBox,
  area: ElementBox,
  margin = 16
): number {
  if (line.top < area.top + margin) return line.top - (area.top + margin);
  if (line.bottom > area.bottom - margin) return line.bottom - (area.bottom - margin);
  return 0;
}

/** Measures the caret's line in a textarea, relative to the textarea's client box. */
export function measureTextareaCaretLine(textarea: HTMLTextAreaElement): ElementBox | null {
  const computed = window.getComputedStyle(textarea);
  const mirror = document.createElement("div");
  mirror.setAttribute("aria-hidden", "true");
  mirror.style.cssText = [
    "position:fixed",
    "left:-9999px",
    "top:0",
    "visibility:hidden",
    "pointer-events:none",
    "white-space:pre-wrap",
    "overflow-wrap:break-word",
    "box-sizing:border-box"
  ].join(";");
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.font = computed.font;
  mirror.style.lineHeight = computed.lineHeight;
  mirror.style.letterSpacing = computed.letterSpacing;
  mirror.style.padding = computed.padding;
  mirror.style.border = computed.border;
  mirror.style.textTransform = computed.textTransform;
  mirror.style.wordBreak = computed.wordBreak;
  mirror.textContent = textarea.value.slice(0, textarea.selectionStart ?? textarea.value.length);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);

  const rect = textarea.getBoundingClientRect();
  const lineHeight =
    parseFloat(computed.lineHeight) ||
    parseFloat(computed.fontSize) * 1.4 ||
    20;
  const borderTop = parseFloat(computed.borderTopWidth) || 0;
  const lineTop = borderTop + marker.offsetTop - textarea.scrollTop;
  const result = { top: rect.top + lineTop, bottom: rect.top + lineTop + lineHeight };
  mirror.remove();
  return result;
}

interface KeyboardInsetPlugin {
  getInset(): Promise<{ inset: number }>;
  addListener(
    eventName: "change",
    listener: (event: { inset: number }) => void
  ): Promise<PluginListenerHandle>;
}

const KeyboardInset = registerPlugin<KeyboardInsetPlugin>("KeyboardInset");

let started = false;
let baselineHeight = 0;
let baselineWidth = 0;
let nativeInset = 0;
let currentViewport: KeyboardViewport = DEFAULT_VIEWPORT;
let nativeHandle: PluginListenerHandle | null = null;
const subscribers = new Set<() => void>();

export function usesNativeAndroidKeyboard(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

function publish(next: KeyboardViewport) {
  const previous = currentViewport;
  if (
    next.height === previous.height &&
    next.top === previous.top &&
    next.inset === previous.inset &&
    next.keyboardOpen === previous.keyboardOpen
  ) {
    return;
  }
  currentViewport = next;
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.style.setProperty("--keyboard-inset", `${next.keyboardOpen ? next.inset : 0}px`);
    root.dataset.keyboard = next.keyboardOpen ? "true" : "false";
  }
  // Android resizes the WebView itself, so modals follow it with fixed inset-0.
  // Notify React only when the keyboard opens or closes or its final inset changes,
  // not on every size frame during the slide animation.
  if (
    usesNativeAndroidKeyboard() &&
    next.keyboardOpen === previous.keyboardOpen &&
    next.inset === previous.inset
  ) {
    return;
  }
  for (const notify of subscribers) notify();
}

function refreshViewport() {
  if (typeof window === "undefined") return;
  const visual = window.visualViewport;
  const innerHeight = window.innerHeight;
  const innerWidth = window.innerWidth;
  // Keep the full-height baseline for this width. Resize can fire before the native
  // inset arrives, so a smaller innerHeight must not replace the baseline.
  if (baselineHeight <= 0 || baselineWidth !== innerWidth) {
    baselineWidth = innerWidth;
    baselineHeight = innerHeight;
  } else if (nativeInset === 0 && innerHeight > baselineHeight) {
    baselineHeight = innerHeight;
  }
  const next = computeKeyboardViewport({
    visualHeight: visual?.height ?? innerHeight,
    visualTop: visual?.offsetTop ?? 0,
    innerHeight,
    baselineHeight,
    nativeInset
  });
  publish(next);
}

function ensureStarted() {
  if (started || typeof window === "undefined") return;
  started = true;
  baselineHeight = window.innerHeight;
  baselineWidth = window.innerWidth;
  window.addEventListener("resize", refreshViewport);
  window.addEventListener("orientationchange", refreshViewport);
  window.addEventListener("pageshow", refreshViewport);
  window.visualViewport?.addEventListener("resize", refreshViewport);
  window.visualViewport?.addEventListener("scroll", refreshViewport);

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android") {
    // The native plugin reports device pixels; layout metrics are in CSS pixels.
    const toCssPixels = (value: number) => Math.max(0, value) / (window.devicePixelRatio || 1);
    void KeyboardInset.getInset()
      .then((result) => {
        nativeInset = toCssPixels(Number(result?.inset) || 0);
        refreshViewport();
      })
      .catch(() => undefined);
    void KeyboardInset.addListener("change", (event) => {
      nativeInset = toCssPixels(Number(event?.inset) || 0);
      refreshViewport();
    })
      .then((handle) => {
        nativeHandle = handle;
        return undefined;
      })
      .catch(() => undefined);
  }

  refreshViewport();
}

export function getKeyboardViewport(): KeyboardViewport {
  if (typeof window !== "undefined" && !started) ensureStarted();
  return currentViewport;
}

export function useKeyboardViewport(active: boolean): KeyboardViewport {
  const [viewport, setViewport] = useState<KeyboardViewport>(getKeyboardViewport);

  useEffect(() => {
    if (!active) return;
    ensureStarted();
    setViewport(currentViewport);
    const update = () => setViewport(currentViewport);
    subscribers.add(update);
    return () => {
      subscribers.delete(update);
    };
  }, [active]);

  return viewport;
}

let bodyLocks = 0;
let previousBodyOverflow = "";

/** Reference-counted body lock so stacked sheets do not unlock each other. */
export function lockBodyScroll(): () => void {
  if (typeof document === "undefined") return () => undefined;
  ensureStarted();
  if (bodyLocks === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  bodyLocks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    bodyLocks = Math.max(0, bodyLocks - 1);
    if (bodyLocks === 0) document.body.style.overflow = previousBodyOverflow;
  };
}

export { nativeHandle as _keyboardNativeHandle };
