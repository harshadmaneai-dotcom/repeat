import { useEffect, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../lib/db";
import {
  emptySleepNotification,
  sleepNotificationFor,
  sleepNotificationKey,
  timerNotificationFor,
  timerNotificationKey
} from "../../lib/sessionNotifications";
import { clearNativeTimer, syncNativeSleep, syncNativeTimer } from "../../lib/timerNative";

/**
 * Keeps Android notifications in step with the saved sessions.
 * The timer and bedtime session have separate notifications, so both can show at once.
 */
export function ActiveSessionNotifier() {
  const timer = useLiveQuery(() => db.activeTimers.get("active"), [], null);
  const disciplineId = timer?.disciplineId;
  const discipline = useLiveQuery(
    () => (disciplineId ? db.disciplines.get(disciplineId) : undefined),
    [disciplineId],
    null
  );
  const alertSetting = useLiveQuery(() => db.settings.get("timerAlerts"), [], undefined);
  const sleep = useLiveQuery(() => db.activeSleep.get("active"), [], null);

  const lastTimerKey = useRef<string | null>(null);
  const lastSleepKey = useRef<string | null>(null);

  useEffect(() => {
    if (timer === null) return;
    const alertsEnabled = alertSetting?.value !== false;
    const options = timer ? timerNotificationFor(timer, discipline ?? null, alertsEnabled, Date.now()) : null;
    const key = timerNotificationKey(options);
    if (lastTimerKey.current === key) return;
    lastTimerKey.current = key;
    if (options) void syncNativeTimer(options);
    else void clearNativeTimer();
  }, [timer, discipline, alertSetting]);

  useEffect(() => {
    if (sleep === null) return;
    const options = sleep ? sleepNotificationFor(sleep) : null;
    const key = sleepNotificationKey(options);
    if (lastSleepKey.current === key) return;
    lastSleepKey.current = key;
    void syncNativeSleep(options ?? emptySleepNotification());
  }, [sleep]);

  return null;
}
