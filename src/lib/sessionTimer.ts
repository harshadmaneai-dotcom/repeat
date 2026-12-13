export const SESSION_LENGTHS = [5, 10, 15, 20, 30] as const;

export interface SessionClock {
  elapsedMs: number;
  targetSeconds: number | null;
  alertedAt: string | null;
}

/** Time left in the session, or null when the session has no fixed length. */
export function sessionRemainingMs(clock: SessionClock): number | null {
  if (clock.targetSeconds == null || clock.targetSeconds <= 0) return null;
  return Math.max(0, clock.targetSeconds * 1000 - Math.max(0, clock.elapsedMs));
}

export function sessionFinished(clock: SessionClock): boolean {
  return sessionRemainingMs(clock) === 0;
}

/** What the ring shows: 0 at the start of the session, 1 at the end. */
export function sessionRingProgress(clock: SessionClock): number {
  if (clock.targetSeconds == null || clock.targetSeconds <= 0) return 0;
  return Math.min(1, Math.max(0, clock.elapsedMs / (clock.targetSeconds * 1000)));
}

/** True only until the alert has rung once for this session. */
export function sessionNeedsAlert(clock: SessionClock): boolean {
  return sessionFinished(clock) && !clock.alertedAt;
}

/** "09:42" or "1:09:42" for a countdown. Rounds up, so it never shows 0 while time is left. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** "20 min", "90 sec" or "1 min 30 sec" for copy and notifications. */
export function describeLength(totalSeconds: number): string {
  const total = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes > 0 && seconds > 0) return `${minutes} min ${seconds} sec`;
  if (minutes > 0) return `${minutes} min`;
  return `${seconds} sec`;
}
