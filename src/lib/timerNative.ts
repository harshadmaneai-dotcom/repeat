import { Capacitor, registerPlugin } from "@capacitor/core";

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

export interface TimerSyncOptions {
  /** Show the countdown in the notification panel. */
  countdown: boolean;
  paused: boolean;
  /** Schedule the alarm for `endAtMs`. */
  alarm: boolean;
  endAtMs: number | null;
  remainingMs: number;
  targetSeconds: number;
}

interface MeditationTimerPlugin {
  sync(options: TimerSyncOptions): Promise<{ exactAlarm: boolean; notifications: boolean }>;
  stopAlarm(): Promise<void>;
  status(): Promise<TimerStatus>;
  openSettings(options: { target: TimerSettingTarget }): Promise<void>;
}

const plugin = registerPlugin<MeditationTimerPlugin>("MeditationTimer");

/** True only inside the Android app, where the native timer exists. */
export function isAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

/** Sets the countdown notification and the scheduled alarm in one step. */
export async function syncNativeTimer(options: TimerSyncOptions): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await plugin.sync(options);
  } catch {
    // An older build without the plugin keeps the in-app timer working.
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
