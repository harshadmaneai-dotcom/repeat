import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * Quick Log links use ?log=1 to open the page's real logging form.
 * It only scrolls and focuses; it never saves an entry by itself.
 * The query lives in the hash route, so read it from the router location.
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
    const focus = () => {
      if (cancelled) return;
      const form = document.querySelector<HTMLElement>("[data-log-form]");
      if (!form) return;
      form.scrollIntoView({ block: "center", behavior: "smooth" });
      const field = form.querySelector<HTMLElement>(
        "input:not([type='hidden']):not([disabled]), textarea:not([disabled]), select:not([disabled])"
      );
      const button = form.querySelector<HTMLElement>("button:not([disabled])");
      (field ?? button ?? form).focus({ preventScroll: true });
    };
    const first = window.setTimeout(focus, 80);
    const second = window.setTimeout(focus, 420);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, [ready, location.search]);
}
