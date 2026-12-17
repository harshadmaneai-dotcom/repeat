import { Capacitor, registerPlugin } from "@capacitor/core";
import type { SleepNotification, TimerNotification } from "./sessionNotifications";

export type TimerSettingTarget = "notifications" | "exactAlarm" | "battery" | "fullScreen";

export interface TimerStatus {
  /** Notification permission is on. */
  notifications: boolean;
  /** Android allows exact alarms, so the ring is on time. */
  exactAlarm: boolean;
  /** True when Android may not pause Kivo to save power. */
  battery: boolean;
  /** The alarm may open over the lock screen. */
  fullScreen: boolean;
  /** The alarm is ringing now. */
  ringing: boolean;
}

export type TimerSyncOptions = TimerNotification;
export type SleepSyncOptions = SleepNotification;

interface MeditationTimerPlugin {
  sync(options: TimerSyncOptions): Promise<{ exactAlarm: boolean; notifications: boolean }>;
  syncSleep(options: SleepSyncOptions): Promise<void>;
  stopAlarm(): Promise<void>;
  status(): Promise<TimerStatus>;
  openSettings(options: { target: TimerSettingTarget }): Promise<void>;
}

const plugin = registerPlugin<MeditationTimerPlugin>("MeditationTimer");

const CLEARED_TIMER: TimerSyncOptions = {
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

/** True only inside the Android app, where the native timer exists. */
export function isAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

/** Sets the active timer notification and the scheduled alarm in one step. */
export async function syncNativeTimer(options: TimerSyncOptions): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await plugin.sync(options);
  } catch {
    // An older build without the plugin keeps the in-app timer working.
  }
}

/** Removes the timer notification and cancels any pending alarm. */
export async function clearNativeTimer(): Promise<void> {
  await syncNativeTimer(CLEARED_TIMER);
}

/** Shows or clears the bedtime tracking notification. */
export async function syncNativeSleep(options: SleepSyncOptions): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await plugin.syncSleep(options);
  } catch {
    // The in-app bedtime tracker still works without a notification.
  }
}

/** Stops a ringing alarm and removes its notification. */
export async function dismissNativeAlarm(): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await plugin.stopAlarm();
  } catch {
    // Nothing to stop.
  }
}

export async function timerStatus(): Promise<TimerStatus | null> {
  if (!isAndroidApp()) return null;
  try {
    return await plugin.status();
  } catch {
    return null;
  }
}

export async function openTimerSetting(target: TimerSettingTarget): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await plugin.openSettings({ target });
  } catch {
    // The user can open the app settings by hand.
  }
}
