import { setSetting, getSetting } from "./repo";
import { isCloudConfigured, supabaseKey, supabaseUrl } from "./supabase";

/**
 * Free Supabase projects pause after a week without traffic. A tiny authenticated
 * health request every few minutes counts as activity and keeps the backend warm
 * while Repeat is open — it never touches user rows.
 */
export const HEARTBEAT_INTERVAL_MS = 4 * 60 * 1000;
const HEARTBEAT_KEY = "sync.lastHeartbeatAt";

export interface HeartbeatResult {
  ok: boolean;
  at: string;
}

export async function pingBackend(): Promise<HeartbeatResult> {
  const at = new Date().toISOString();
  if (!isCloudConfigured) return { ok: false, at };
  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/health`, {
      method: "GET",
      headers: { apikey: supabaseKey },
      cache: "no-store"
    });
    if (response.ok) await setSetting(HEARTBEAT_KEY, at);
    return { ok: response.ok, at };
  } catch {
    return { ok: false, at };
  }
}

export async function lastHeartbeatAt(): Promise<string | null> {
  const value = await getSetting<string | null>(HEARTBEAT_KEY, null);
  return typeof value === "string" ? value : null;
}

/** Runs immediately, then every few minutes, but only while the app is visible. */
export function startHeartbeat(onBeat?: (result: HeartbeatResult) => void): () => void {
  if (!isCloudConfigured) return () => undefined;
  let stopped = false;

  const beat = () => {
    if (stopped || document.visibilityState === "hidden") return;
    void pingBackend().then((result) => onBeat?.(result));
  };

  beat();
  const timer = window.setInterval(beat, HEARTBEAT_INTERVAL_MS);
  const onVisible = () => {
    if (document.visibilityState === "visible") beat();
  };
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
