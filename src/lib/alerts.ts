import { Capacitor } from "@capacitor/core";

const ALERT_ID = 1001;
const CHANNEL_ID = "session-alerts";

type PermissionState = "granted" | "denied" | "prompt" | "unsupported";

interface NativeNotifications {
  checkPermissions(): Promise<{ display: PermissionState }>;
  requestPermissions(): Promise<{ display: PermissionState }>;
  createChannel(channel: Record<string, unknown>): Promise<void>;
  schedule(options: { notifications: Record<string, unknown>[] }): Promise<void>;
  cancel(options: { notifications: { id: number }[] }): Promise<void>;
}

let native: NativeNotifications | null = null;
let nativeLoaded = false;

async function notificationsPlugin(): Promise<NativeNotifications | null> {
  if (!Capacitor.isNativePlatform()) return null;
  if (nativeLoaded) return native;
  nativeLoaded = true;
  try {
    const module = await import("@capacitor/local-notifications");
    native = module.LocalNotifications as unknown as NativeNotifications;
    return native;
  } catch {
    native = null;
    return null;
  }
}

/* ---------- Vibration ---------- */

export function vibrate(pattern: number | number[]): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* some browsers block vibration; the rest of the alert still runs */
  }
}

/** A short tick when a button is pressed. */
export function tapFeedback(): void {
  vibrate(8);
}

/** A slightly longer buzz when the write has landed. */
export function successFeedback(): void {
  vibrate(20);
}

/** The finish pattern: three long pulses. */
export function alertVibration(): void {
  vibrate([0, 400, 220, 400, 220, 600]);
}

export function stopVibration(): void {
  vibrate(0);
}

/* ---------- Permission ---------- */

export async function alertPermission(): Promise<PermissionState> {
  const plugin = await notificationsPlugin();
  if (plugin) {
    try {
      return (await plugin.checkPermissions()).display;
    } catch {
      return "unsupported";
    }
  }
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission === "default" ? "prompt" : Notification.permission;
}

export async function requestAlertPermission(): Promise<boolean> {
  const plugin = await notificationsPlugin();
  if (plugin) {
    try {
      let state = await plugin.checkPermissions();
      if (state.display !== "granted") state = await plugin.requestPermissions();
      if (state.display !== "granted") return false;
      await plugin.createChannel({
        id: CHANNEL_ID,
        name: "Session alerts",
        description: "Rings when a timed session finishes.",
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true
      });
      return true;
    } catch {
      return false;
    }
  }
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    return (await Notification.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

/* ---------- Notifications ---------- */

export async function notifyNow(title: string, body: string): Promise<void> {
  const plugin = await notificationsPlugin();
  if (plugin) {
    try {
      await plugin.schedule({ notifications: [{ id: ALERT_ID, title, body, channelId: CHANNEL_ID }] });
      return;
    } catch {
      /* fall through to the browser API */
    }
  }
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, tag: "kivo-session" });
  } catch {
    /* the in-app panel still shows the result */
  }
}

/** Ask the operating system to show this alert even when the app is closed. */
export async function scheduleSessionAlert(at: Date, title: string, body: string): Promise<void> {
  const plugin = await notificationsPlugin();
  if (!plugin || at.getTime() <= Date.now()) return;
  try {
    await plugin.cancel({ notifications: [{ id: ALERT_ID }] });
    await plugin.schedule({
      notifications: [
        {
          id: ALERT_ID,
          title,
          body,
          channelId: CHANNEL_ID,
          schedule: { at, allowWhileIdle: true }
        }
      ]
    });
  } catch {
    /* scheduling needs the native build; the in-app alarm still runs */
  }
}

export async function cancelSessionAlert(): Promise<void> {
  const plugin = await notificationsPlugin();
  if (!plugin) return;
  try {
    await plugin.cancel({ notifications: [{ id: ALERT_ID }] });
  } catch {
    /* nothing to cancel */
  }
}

/* ---------- Chime ---------- */

let audio: AudioContext | null = null;
let chimeTimer: number | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) audio = new Ctor();
  if (audio.state === "suspended") void audio.resume();
  return audio;
}

function bell(context: AudioContext, frequency: number, offset: number): void {
  const start = context.currentTime + offset;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = "sine";
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(start);
  osc.stop(start + 1.6);
}

/** A three-note bell that repeats until stopChime(). */
export function playChime(): void {
  stopChime();
  const context = audioContext();
  if (!context) return;
  const ring = () => {
    [660, 880, 990].forEach((frequency, index) => bell(context, frequency, index * 0.3));
  };
  ring();
  chimeTimer = window.setInterval(ring, 2400);
}

export function stopChime(): void {
  if (chimeTimer == null) return;
  window.clearInterval(chimeTimer);
  chimeTimer = null;
}
