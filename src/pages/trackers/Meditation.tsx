import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Bell, BellOff, Check, Pause, Play, Square, Volume2, X } from "lucide-react";
import { db } from "../../lib/db";
import { formatShortDate, formatTime, lastNDays, relativeDayLabel, todayKey } from "../../lib/date";
import {
  alertVibration,
  notifyNow,
  playChime,
  requestAlertPermission,
  stopChime,
  stopVibration,
  successFeedback,
  tapFeedback
} from "../../lib/alerts";
import {
  dismissNativeAlarm,
  isAndroidApp,
  openTimerSetting,
  syncNativeTimer,
  timerStatus,
  type TimerSettingTarget,
  type TimerStatus
} from "../../lib/timerNative";
import {
  clearTimer,
  createActivity,
  markTimerAlerted,
  pauseTimer,
  resumeTimer,
  saveTimerSession,
  setSetting,
  startTimer,
  timerElapsedMs
} from "../../lib/repo";
import { formatAmount, groupByDate, progressForDate, streakFor, timerStats } from "../../lib/stats";
import { describeLength, formatCountdown, SESSION_LENGTHS, sessionNeedsAlert, sessionRemainingMs, timerPlan } from "../../lib/sessionTimer";
import { useLogWhen } from "../../lib/useLogWhen";
import { useLogIntent } from "../../lib/logIntent";
import type { Activity } from "../../lib/types";
import { ActivityEditorSheet } from "../../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../../components/tracker/DayTimeline";
import { PageHeader, Pill, StatTile } from "../../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { ErrorText, Field, Input } from "../../components/ui/field";
import { WhenField } from "../../components/tracker/WhenField";
import { useToast } from "../../components/ui/toast";
import { cn } from "../../lib/utils";

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Digits only, so the duration boxes never hold letters or symbols. */
function digits(value: string): string {
  return value.replace(/[^0-9]/g, "").slice(0, 3);
}

export function MeditationPage() {
  const toast = useToast();
  const meditation = useLiveQuery(() => db.disciplines.get("meditation"), [], undefined);
  const activities = useLiveQuery(() => db.activities.where("disciplineId").equals("meditation").toArray(), [], []);
  const timer = useLiveQuery(() => db.activeTimers.get("active"), [], undefined);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const alertSetting = useLiveQuery(() => db.settings.get("timerAlerts"), [], undefined);
  const [now, setNow] = useState(Date.now());
  /** The duration being set up, kept as text so the boxes can be typed in. */
  const [duration, setDuration] = useState<{ minutes: string; seconds: string } | null>(null);
  const [ringing, setRinging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timerError, setTimerError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Activity | null>(null);
  const when = useLogWhen();
  const [pastMinutes, setPastMinutes] = useState("");
  /** Remembers which session already rang, so one session never rings twice. */
  const alerting = useRef<string | null>(null);
  const testTimer = useRef<number | null>(null);
  const syncedPlan = useRef<string | null>(null);
  const [nativeStatus, setNativeStatus] = useState<TimerStatus | null>(null);

  const alertsEnabled = alertSetting ? alertSetting.value !== false : true;
  useLogIntent(Boolean(meditation));

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const today = todayKey();
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => (meditation ? new Map([[meditation.id, meditation]]) : new Map()), [meditation]);
  const booksById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const progress = meditation ? progressForDate(meditation, grouped, today, weekStartsOn) : null;
  const stats = timerStats(activities);
  const streak = meditation ? streakFor(meditation, grouped, today, weekStartsOn) : { count: 0, unit: "day" as const };
  const recentKeys = lastNDays(7);
  const historyDays = [...grouped.keys()].filter((key) => key < today && key >= recentKeys[0]!).sort((a, b) => b.localeCompare(a));

  const defaultMinutes = Math.max(1, Math.round(progress?.target ?? 10));
  const chosen = duration ?? { minutes: String(defaultMinutes), seconds: "0" };
  const chosenSeconds = Math.min(180 * 60, Math.max(0, (Number(chosen.minutes) || 0) * 60 + (Number(chosen.seconds) || 0)));
  const plannedSeconds = timer?.targetSeconds ?? (chosenSeconds || defaultMinutes * 60);
  const elapsedMs = timer ? timerElapsedMs(timer, now) : 0;
  const clock = { elapsedMs, targetSeconds: timer ? plannedSeconds : null, alertedAt: timer?.alertedAt ?? null };
  const remainingMs = sessionRemainingMs(clock);
  const finished = Boolean(timer) && remainingMs === 0;
  const remainingFraction = remainingMs != null && plannedSeconds > 0 ? remainingMs / (plannedSeconds * 1000) : 0;
  const countdown = timer && remainingMs != null ? formatCountdown(remainingMs) : "";
  // The end time comes from the saved start, so it does not drift while the app is away.
  const endsAtMs =
    timer && timer.state === "running" && timer.targetSeconds != null
      ? new Date(timer.runStartedAt).getTime() + timer.targetSeconds * 1000 - timer.accumulatedMs
      : null;
  const plan = timerPlan({
    present: Boolean(timer),
    state: timer?.state ?? "running",
    remainingMs: timer ? remainingMs : null,
    endsAtMs,
    alerts: alertsEnabled
  });
  const planSignature = `${plan.countdown}|${plan.paused}|${plan.alarm}|${plan.endsAtMs ?? 0}|${
    plan.paused ? Math.ceil(plan.remainingMs / 1000) : 0
  }`;

  useEffect(() => {
    if (!timer || timer.state !== "running") return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timer?.id, timer?.state, timer?.runStartedAt, timer]);

  // Back from the lock screen: recompute at once instead of waiting for the next tick.
  useEffect(() => {
    const bump = () => setNow(Date.now());
    const onVisible = () => {
      if (document.visibilityState === "visible") bump();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", bump);
    window.addEventListener("pageshow", bump);
    let remove: (() => void) | null = null;
    if (Capacitor.isNativePlatform()) {
      void App.addListener("appStateChange", (state) => {
        if (state.isActive) bump();
      }).then((handle) => {
        remove = () => void handle.remove();
      });
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", bump);
      window.removeEventListener("pageshow", bump);
      remove?.();
    };
  }, []);

  useEffect(() => stopChime, []);

  const loadNativeStatus = () => {
    if (!isAndroidApp()) return;
    void timerStatus().then((next) => {
      if (next) setNativeStatus(next);
    });
  };

  // The native side owns the countdown notification and the scheduled alarm.
  useEffect(() => {
    if (!isAndroidApp()) return;
    if (syncedPlan.current === planSignature) return;
    syncedPlan.current = planSignature;
    void syncNativeTimer({
      countdown: plan.countdown,
      paused: plan.paused,
      alarm: plan.alarm,
      endAtMs: plan.endsAtMs,
      remainingMs: plan.remainingMs,
      targetSeconds: plannedSeconds
    });
  }, [planSignature]);

  // Refresh the permission card when the page opens or the session changes.
  useEffect(() => {
    if (!isAndroidApp()) return;
    loadNativeStatus();
    const onVisible = () => {
      if (document.visibilityState === "visible") loadNativeStatus();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", loadNativeStatus);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", loadNativeStatus);
    };
  }, [timer?.id, timer?.state]);

  // The alarm rings on its own. Follow it, so the stop button matches the sound.
  useEffect(() => {
    if (!finished || !isAndroidApp()) return;
    let alive = true;
    const read = () => {
      void timerStatus().then((next) => {
        if (alive && next) setRinging(next.ringing);
      });
    };
    read();
    const id = window.setInterval(read, 1500);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [finished]);

  // Ring once when the planned time is done, and mark it so a resume stays quiet.
  useEffect(() => {
    if (!timer || timer.state !== "running") return;
    if (!sessionNeedsAlert(clock)) return;
    const signature = `${timer.sessionStartedAt}:${plannedSeconds}`;
    if (alerting.current === signature) return;
    alerting.current = signature;
    void markTimerAlerted();
    if (alertsEnabled) {
      setRinging(true);
      if (isAndroidApp()) {
        // Android rings the alarm from its own service, so the app stays quiet.
        loadNativeStatus();
      } else {
        playChime();
        alertVibration();
        void notifyNow("Meditation finished", `${describeLength(plannedSeconds)} session is complete.`);
      }
    }
    // The clock object is rebuilt each render; these values are what decide the alert.
  }, [timer?.id, timer?.alertedAt, timer?.state, finished, alertsEnabled, plannedSeconds]);

  // A saved or discarded session leaves nothing ringing.
  useEffect(() => {
    if (timer) return;
    stopChime();
    stopVibration();
    setRinging(false);
  }, [timer]);

  const stopAlert = () => {
    stopChime();
    stopVibration();
    void dismissNativeAlarm();
    setRinging(false);
    setNow(Date.now());
  };

  const start = async () => {
    if (!meditation) return;
    const seconds = chosenSeconds;
    if (seconds <= 0) {
      setTimerError("Set a length of at least one second.");
      return;
    }
    tapFeedback();
    try {
      await startTimer(meditation.id, seconds);
      alerting.current = null;
      setTimerError(null);
      setNow(Date.now());
      void requestAlertPermission();
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not start the timer.");
    }
  };

  const choosePreset = (minutes: number) => {
    tapFeedback();
    setDuration({ minutes: String(minutes), seconds: "0" });
  };

  const togglePause = async () => {
    tapFeedback();
    try {
      if (timer?.state === "running") {
        await pauseTimer();
        stopChime();
        setRinging(false);
      } else {
        await resumeTimer();
        setNow(Date.now());
      }
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not update the timer.");
    }
  };

  const end = async () => {
    if (!timer) return;
    stopAlert();
    successFeedback();
    try {
      const activity = await saveTimerSession(timer);
      toast(`Session saved · ${formatAmount((activity.durationSec ?? 0) / 60, "min")}`);
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not save the session.");
    }
  };

  /** Cancel ends the session silently: no alarm, no record. */
  const cancel = async () => {
    if (!timer) return;
    stopAlert();
    try {
      await clearTimer();
      toast("Session canceled");
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not cancel the timer.");
    }
  };

  const logPast = async () => {
    if (!meditation) return;
    const minutes = Number(pastMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setError("Enter how many minutes you sat for.");
      return;
    }
    try {
      const startedAt = when.at();
      await createActivity({
        disciplineId: meditation.id,
        occurredAt: startedAt,
        endedAt: new Date(new Date(startedAt).getTime() + minutes * 60000).toISOString(),
        durationSec: Math.round(minutes * 60),
        unit: "min",
        source: "manual"
      });
      setPastMinutes("");
      when.reset();
      successFeedback();
      toast(`Session added · ${formatAmount(minutes, "min")}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that session.");
    }
  };

  const toggleAlerts = async () => {
    tapFeedback();
    const next = !alertsEnabled;
    try {
      await setSetting("timerAlerts", next);
      if (!next) stopAlert();
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not save that setting.");
    }
  };

  const testAlert = async () => {
    tapFeedback();
    setTimerError(null);
    setRinging(true);
    playChime();
    alertVibration();
    const granted = await requestAlertPermission();
    await notifyNow("Kivo alert test", "Sound, vibration and notifications work.");
    if (!granted) setTimerError("Notifications are blocked for Kivo. The sound and the vibration still work in the app.");
    if (testTimer.current) window.clearTimeout(testTimer.current);
    testTimer.current = window.setTimeout(() => {
      stopChime();
      stopVibration();
      setRinging(false);
    }, 6000);
  };

  useEffect(
    () => () => {
      if (testTimer.current) window.clearTimeout(testTimer.current);
    },
    []
  );

  if (!meditation || !progress) {
    return <Card>Meditation tracking is unavailable.</Card>;
  }

  const paused = timer?.state === "paused";
  const presetActive = !timer && Number(chosen.seconds || 0) === 0 && SESSION_LENGTHS.includes(Number(chosen.minutes) as (typeof SESSION_LENGTHS)[number]);
  const missingSettings = nativeStatus
    ? ([{ target: "notifications", title: "Notifications are blocked", detail: "Turn on notifications so the countdown and the alarm can show.", action: "Open" },
        { target: "exactAlarm", title: "Exact alarms are blocked", detail: "Android may ring the alarm late. Allow alarms and reminders for Kivo.", action: "Allow" },
        { target: "battery", title: "Battery saver can stop the alarm", detail: "Open battery settings and set Kivo to Unrestricted.", action: "Open" },
        { target: "fullScreen", title: "The alarm cannot open over the lock screen", detail: "Allow full-screen notifications. The ring and the sound still work.", action: "Allow" }
      ].filter((item) => {
        if (item.target === "notifications") return !nativeStatus.notifications;
        if (item.target === "exactAlarm") return !nativeStatus.exactAlarm;
        if (item.target === "battery") return !nativeStatus.battery;
        return !nativeStatus.fullScreen;
      }) as { target: TimerSettingTarget; title: string; detail: string; action: string }[])
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Discipline"
        title="Meditation"
        description={meditation.description}
        action={<Pill>{formatAmount(progress.target, "min")} / day</Pill>}
      />

      <GlowCard color={meditation.color} className="p-5 sm:p-6" data-log-form>
        <div className="relative z-10">
          {!timer ? (
            /* ------------------------------- setup ------------------------------- */
            <div className="flex flex-col items-center gap-5">
              <div className="text-center">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/35">Session length</p>
                <p className="mt-1 text-[11.5px] text-white/40">Set minutes and seconds, then start.</p>
              </div>

              <div className="flex max-w-full flex-wrap items-end justify-center gap-2">
                <label className="flex min-w-0 flex-col items-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Session minutes"
                    value={chosen.minutes}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => setDuration({ ...chosen, minutes: digits(event.target.value) })}
                    className="w-[38vw] min-w-[5.2rem] max-w-[8rem] rounded-2xl border border-white/[0.08] bg-black/25 px-2 py-2.5 text-center text-[30px] font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#a78bfa]/60"
                  />
                  <span className="mt-1.5 text-[10px] uppercase tracking-[0.12em] text-white/30">min</span>
                </label>
                <span className="pb-7 text-[26px] font-light text-white/25">:</span>
                <label className="flex flex-col items-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Session seconds"
                    value={chosen.seconds}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => setDuration({ ...chosen, seconds: digits(event.target.value).slice(-2) })}
                    className="w-[38vw] min-w-[5.2rem] max-w-[8rem] rounded-2xl border border-white/[0.08] bg-black/25 px-2 py-2.5 text-center text-[30px] font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#a78bfa]/60"
                  />
                  <span className="mt-1.5 text-[10px] uppercase tracking-[0.12em] text-white/30">sec</span>
                </label>
              </div>

              <p className="text-[12px] text-white/45">
                Total <span className="font-medium text-white/80">{formatCountdown(Math.min(180 * 60, chosenSeconds) * 1000)}</span>
                {" · "}
                target {formatAmount(progress.target, "min")} today
              </p>

              <div className="flex flex-wrap justify-center gap-1.5">
                {SESSION_LENGTHS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={presetActive && Number(chosen.minutes) === minutes}
                    onClick={() => choosePreset(minutes)}
                    className={cn(
                      "rounded-xl border px-3 py-1.5 text-[11.5px] font-medium transition-colors",
                      presetActive && Number(chosen.minutes) === minutes
                        ? "border-[#a78bfa]/50 bg-[#a78bfa]/15 text-white"
                        : "border-white/[0.08] bg-white/[0.03] text-white/50 hover:text-white"
                    )}
                  >
                    {minutes} min
                  </button>
                ))}
              </div>

              <Button size="md" onClick={() => void start()} className="px-6">
                <Play size={15} /> Start session
              </Button>
              <p className="text-[10.5px] text-white/30">Kivo rings when the time is done. Your data stays on this device.</p>
            </div>
          ) : (
            /* ----------------------------- running ------------------------------ */
            <div className="flex flex-col items-center gap-5">
              <div className="relative h-[min(15rem,72vw)] w-[min(15rem,72vw)]">
                <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle cx="64" cy="64" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
                  <circle
                    cx="64"
                    cy="64"
                    r={RADIUS}
                    fill="none"
                    stroke={finished ? "#6df3d2" : ringing ? "#ffd27a" : meditation.color}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={CIRCUMFERENCE}
                    strokeDashoffset={CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, remainingFraction)))}
                    style={{ transition: "stroke-dashoffset 500ms linear" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <p
                    className={cn(
                      "font-semibold tabular-nums tracking-[-0.03em] text-white",
                      countdown.length > 5 ? "px-3 text-[26px] sm:text-[36px]" : "text-[32px] sm:text-[46px]"
                    )}
                    aria-label="Time remaining"
                  >
                    {countdown}
                  </p>
                  <p className={cn("mt-1 text-[11px]", paused ? "text-[#ffd27a]" : finished ? "text-[#6df3d2]" : "text-white/40")}>
                    {finished ? "Complete" : paused ? "Paused" : "Remaining"}
                  </p>
                </div>
              </div>

              {finished ? (
                <div className="w-full max-w-sm rounded-2xl border border-[#2ee6b6]/30 bg-[#2ee6b6]/[0.08] p-4 text-center">
                  <p className="flex items-center justify-center gap-1.5 text-[14px] font-semibold text-[#6df3d2]">
                    <Check size={15} /> Session complete
                  </p>
                  <p className="mt-1 text-[11.5px] leading-5 text-white/55">
                    You sat for {describeLength(plannedSeconds)}. Save the session, or discard it.
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {ringing ? (
                      <Button size="sm" variant="secondary" onClick={stopAlert}>
                        <BellOff size={13} /> Stop alarm
                      </Button>
                    ) : null}
                    <Button size="sm" onClick={() => void end()}>
                      Save session
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void cancel()}>
                      Discard
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button onClick={() => void togglePause()} variant="secondary">
                      {paused ? <><Play size={15} /> Resume</> : <><Pause size={15} /> Pause</>}
                    </Button>
                    <Button onClick={() => void end()} variant="secondary">
                      <Square size={13} /> End &amp; save
                    </Button>
                    <Button onClick={() => void cancel()} variant="ghost">
                      <X size={14} /> Cancel
                    </Button>
                  </div>
                  <p className="text-center text-[10.5px] leading-4 text-white/30">
                    Started at {formatTime(timer.sessionStartedAt)}. The countdown uses the saved start time, so
                    locking the screen or switching apps does not reset it.
                  </p>
                </>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-white/[0.06] pt-4 sm:justify-between">
            <div className="flex max-w-full flex-wrap items-center gap-2">
              <Pill tone={progress.met ? "success" : "neutral"}>
                {progress.met ? <><Check size={10} /> Today's target met</> : `${formatAmount(progress.current, "min")} today`}
              </Pill>
              <Pill tone="neutral">{streak.count} {streak.unit === "week" ? "wk" : "day"} streak</Pill>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={alertsEnabled}
                onClick={() => void toggleAlerts()}
                className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/60 transition-colors hover:text-white"
              >
                <span className={cn("relative h-4 w-7 rounded-full transition-colors", alertsEnabled ? "bg-[#7a2ff2]" : "bg-white/15")}>
                  <span
                    className={cn(
                      "absolute top-0.5 h-3 w-3 rounded-full bg-white transition-[left]",
                      alertsEnabled ? "left-3.5" : "left-0.5"
                    )}
                  />
                </span>
                <Volume2 size={12} /> Sound &amp; vibration
              </button>
              <Button size="sm" variant="ghost" onClick={() => void testAlert()}>
                <Bell size={12} /> Test alert
              </Button>
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 text-[10.5px] leading-snug text-white/35">
              <span>Today</span>
              <span>{formatAmount(progress.current, "min")} / {formatAmount(progress.target, "min")}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${progress.pct}%`, backgroundColor: meditation.color }} />
            </div>
          </div>

          <ErrorText>{timerError}</ErrorText>
        </div>
      </GlowCard>

      {isAndroidApp() && missingSettings.length ? (
        <Card className="p-4 sm:p-5">
          <SectionHeader
            title="Timer reliability"
            description="Kivo needs these settings to ring while your phone is locked or the app is closed."
          />
          <div className="mt-3 space-y-2">
            {missingSettings.map((item) => (
              <div
                key={item.target}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
              >
                <div className="min-w-0 flex-1 basis-[10rem]">
                  <p className="text-[12.5px] font-medium leading-snug text-white/80">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-white/45">{item.detail}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => void openTimerSetting(item.target)}>
                  {item.action}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Log a session you already did"
          description="Sat for ten minutes before you opened the app? Add it with the time it started."
        />
        <div className="mt-3 grid gap-3 sm:grid-cols-[1.4fr_0.6fr]">
          <WhenField value={when.value} onChange={when.setValue} label="Started at" />
          <Field label="Minutes">
            <Input
              type="number"
              min="1"
              inputMode="numeric"
              placeholder="10"
              value={pastMinutes}
              onChange={(event) => setPastMinutes(event.target.value)}
            />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap justify-end">
          <Button size="sm" variant="secondary" onClick={() => void logPast()}>
            Add past session
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
      </Card>

      <div className="stat-grid">
        <StatTile label="Total time" value={formatAmount(stats.totalMinutes, "min")} />
        <StatTile label="Average session" value={formatAmount(stats.avgMinutes, "min")} />
        <StatTile label="Days practiced" value={stats.days} />
      </div>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Session history"
          description="Completed and saved sessions. Interrupted sessions stay unsaved until you decide."
          action={<Pill>{stats.sessions} sessions</Pill>}
        />
        <div className="mt-3 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-[10.5px] font-medium text-white/40">Today · {formatShortDate(today)}</p>
            <DayTimeline
              activities={grouped.get(today) ?? []}
              disciplinesById={disciplinesById}
              booksById={booksById}
              onSelect={setEditing}
              emptyLabel="No saved session today."
            />
          </div>
          <div className="max-h-[22rem] space-y-4 overflow-y-auto pr-1">
            {historyDays.length ? historyDays.map((key) => (
              <div key={key}>
                <p className="mb-1 text-[10.5px] font-medium text-white/40">{relativeDayLabel(key)}</p>
                <DayTimeline
                  activities={grouped.get(key) ?? []}
                  disciplinesById={disciplinesById}
                  booksById={booksById}
                  onSelect={setEditing}
                  showGaps={false}
                />
              </div>
            )) : (
              <p className="text-[12px] leading-5 text-white/30">Past sessions will appear here. Each completed session records its real start and end time.</p>
            )}
          </div>
        </div>
      </Card>

      <ActivityEditorSheet
        activity={editing}
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        disciplinesById={disciplinesById}
        booksById={booksById}
      />
    </div>
  );
}
