import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * Quick Log links use ?log=1 to open the page at its logging form. The form is
 * scrolled into view immediately, without focusing a field, so presets are visible
 * and the keyboard stays closed until the user taps a field.
 */
export function useLogIntent(ready: boolean, onOpen?: () => void) {
  const handled = useRef(false);
  const callback = useRef(onOpen);
  callback.current = onOpen;
  const location = useLocation();

  useEffect(() => {
    if (!ready || handled.current) return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(location.search);
    if (params.get("log") !== "1") return;
    handled.current = true;
    callback.current?.();
    let cancelled = false;
    const revealForm = () => {
      if (cancelled) return;
      const form = document.querySelector<HTMLElement>("[data-log-form]");
      form?.scrollIntoView({ block: "start" });
    };
    const frame = window.requestAnimationFrame(revealForm);
    const timer = window.setTimeout(revealForm, 90);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [ready, location.search]);
}
