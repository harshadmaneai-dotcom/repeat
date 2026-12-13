import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { isTodayValue, nowDateTimeValue } from "./date";
import { isNearNow, resolveLogTimestamp } from "./logWhen";

export interface LogWhen {
  value: string;
  /** Pick a day and time. Marks the value as chosen, so it stops following the clock. */
  setValue: (value: string) => void;
  /** Hand the field back to the clock, e.g. after a save. */
  reset: () => void;
  /** The timestamp to save. Uses the live clock while the user has not picked a time. */
  at: () => string;
  isCustom: boolean;
  /** The user really picked an earlier day. */
  backdated: boolean;
}

/**
 * The log time follows the clock until the user picks one, so an entry left open
 * for an hour is still saved at the moment the button is pressed. The field also
 * re-reads the clock every minute, on focus and when the app comes back.
 */
export function useLogWhen(): LogWhen {
  const [value, setStored] = useState(() => nowDateTimeValue());
  const [isCustom, setIsCustom] = useState(false);

  const setValue = useCallback((next: string) => {
    setIsCustom(!isNearNow(next, Date.now()));
    setStored(next);
  }, []);

  const reset = useCallback(() => {
    setIsCustom(false);
    setStored(nowDateTimeValue());
  }, []);

  useEffect(() => {
    const refresh = () => {
      if (!isCustom) setStored(nowDateTimeValue());
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    // A short tick keeps the shown minute right, even after the app was frozen.
    const tick = window.setInterval(refresh, 15_000);
    let remove: (() => void) | null = null;
    if (Capacitor.isNativePlatform()) {
      void App.addListener("appStateChange", (state) => {
        if (state.isActive) refresh();
      }).then((handle) => {
        remove = () => void handle.remove();
      });
      void App.addListener("resume", refresh).then((handle) => {
        const previous = remove;
        remove = () => {
          previous?.();
          void handle.remove();
        };
      });
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.clearInterval(tick);
      remove?.();
    };
  }, [isCustom]);

  const at = useCallback(() => resolveLogTimestamp(value, isCustom, Date.now()), [isCustom, value]);

  return {
    value,
    setValue,
    reset,
    at,
    isCustom,
    backdated: isCustom && !isTodayValue(value)
  };
}
