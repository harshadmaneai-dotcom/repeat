import { useEffect, useState } from "react";

/** Short, shared timing so every control feels part of the same app. */
export const MOTION = {
  fast: 120,
  base: 180,
  slow: 220,
  sheetExit: 170,
  menuExit: 110
} as const;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(REDUCED_QUERY).matches;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(REDUCED_QUERY);
    const update = () => setReduced(media.matches);
    update();
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
    media.addListener?.(update);
    return () => media.removeListener?.(update);
  }, []);

  return reduced;
}

/**
 * Keeps an overlay mounted while its exit transition runs.
 * `state` drives CSS transitions from closed to open, and back again.
 */
export function usePresence(open: boolean, duration: number = MOTION.base) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<"open" | "closed">(open && reduced ? "open" : "closed");

  useEffect(() => {
    let frame = 0;
    let secondFrame = 0;
    let timer = 0;

    if (open) {
      setMounted(true);
      if (reduced) {
        setState("open");
      } else {
        setState("closed");
        frame = window.requestAnimationFrame(() => {
          secondFrame = window.requestAnimationFrame(() => setState("open"));
        });
      }
      return () => {
        window.cancelAnimationFrame(frame);
        window.cancelAnimationFrame(secondFrame);
      };
    }

    setState("closed");
    if (reduced) {
      setMounted(false);
      return;
    }
    timer = window.setTimeout(() => setMounted(false), duration);
    return () => window.clearTimeout(timer);
    // `mounted` is intentionally left out so the exit timer is not reset while it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reduced, duration]);

  return { mounted, state, reduced };
}
