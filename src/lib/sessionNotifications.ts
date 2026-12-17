import type { ActiveSleep, ActiveTimer, Discipline } from "./types";
import { disciplinePath } from "./nav";

export type NativeTimerKind = "countdown" | "elapsed";

/** What the Android timer notification should show right now. */
export interface TimerNotification {
  visible: boolean;
  kind: NativeTimerKind;
  title: string;
  paused: boolean;
  alarm: boolean;
  endAtMs: number | null;
  remainingMs: number;
  elapsedMs: number;
  runStartedAtMs: number | null;
  openPath: string;
}

export function emptyTimerNotification(): TimerNotification {
  return {
    visible: false,
    kind: "countdown",
    title: "Timer",
    paused: false,
    alarm: false,
    endAtMs: null,
    remainingMs: 0,
    elapsedMs: 0,
    runStartedAtMs: null,
    openPath: "/"
  };
}

/** Elapsed time of a timer, including the current run when it is not paused. */
export function timerElapsedAt(timer: ActiveTimer, now = Date.now()): number {
  const running = timer.state === "running" ? Math.max(0, now - new Date(timer.runStartedAt).getTime()) : 0;
  return timer.accumulatedMs + running;
}

/**
 * Builds the timer notification state.
 * - A timer with a planned length shows a countdown and keeps its alarm.
 * - An open timer (for example "Work session") shows elapsed time counting up.
 * - A finished countdown returns null, so its notification clears while the alarm rings.
 */
export function timerNotificationFor(
  timer: ActiveTimer | null | undefined,
  discipline: Discipline | null | undefined,
  alertsEnabled: boolean,
  now = Date.now()
): TimerNotification | null {
  if (!timer) return null;
  const elapsedMs = timerElapsedAt(timer, now);
  const paused = timer.state === "paused";
  const title = discipline?.name?.trim() || "Timer";
  const openPath = discipline ? disciplinePath(discipline.id) : "/";
  const runStartedAtMs = paused ? null : new Date(timer.runStartedAt).getTime();

  if (timer.targetSeconds && timer.targetSeconds > 0) {
    const remainingMs = Math.max(0, timer.targetSeconds * 1000 - elapsedMs);
    if (remainingMs === 0) return null;
    const endAtMs = paused ? null : new Date(timer.runStartedAt).getTime() + timer.targetSeconds * 1000 - timer.accumulatedMs;
    return {
      visible: true,
      kind: "countdown",
      title,
      paused,
      alarm: !paused && alertsEnabled && !timer.alertedAt && endAtMs != null,
      endAtMs,
      remainingMs,
      elapsedMs,
      runStartedAtMs,
      openPath
    };
  }

  return {
    visible: true,
    kind: "elapsed",
    title,
    paused,
    alarm: false,
    endAtMs: null,
    remainingMs: 0,
    elapsedMs,
    runStartedAtMs,
    openPath
  };
}

/** Two states with the same key draw the same notification. */
export function timerNotificationKey(notification: TimerNotification | null): string {
  if (!notification || !notification.visible) return "off";
  if (notification.kind === "countdown") {
    return [
      "countdown",
      notification.title,
      notification.paused ? "paused" : "running",
      notification.alarm ? "alarm" : "quiet",
      notification.endAtMs ?? 0,
      notification.paused ? Math.ceil(notification.remainingMs / 1000) : 0,
      notification.openPath
    ].join("|");
  }
  return [
    "elapsed",
    notification.title,
    notification.paused ? "paused" : "running",
    notification.runStartedAtMs ?? 0,
    notification.paused ? Math.round(notification.elapsedMs / 1000) : 0,
    notification.openPath
  ].join("|");
}

export interface SleepNotification {
  active: boolean;
  startedAtMs: number;
  openPath: string;
}

export function emptySleepNotification(): SleepNotification {
  return { active: false, startedAtMs: 0, openPath: "/sleep" };
}

export function sleepNotificationFor(session: ActiveSleep | null | undefined): SleepNotification | null {
  if (!session) return null;
  const startedAtMs = new Date(session.startedAt).getTime();
  if (!Number.isFinite(startedAtMs)) return null;
  return { active: true, startedAtMs, openPath: "/sleep" };
}

export function sleepNotificationKey(notification: SleepNotification | null): string {
  return notification?.active ? `sleep|${notification.startedAtMs}|${notification.openPath}` : "off";
}
