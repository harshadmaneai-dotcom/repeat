import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Pause, Play, Square, Trash2 } from "lucide-react";
import { db } from "../../lib/db";
import { formatSeconds, formatShortDate, formatTime, lastNDays, nowDateTimeValue, parseDateTimeInput, relativeDayLabel, todayKey } from "../../lib/date";
import { clearTimer, createActivity, pauseTimer, resumeTimer, saveTimerSession, startTimer, timerElapsedMs } from "../../lib/repo";
import { formatAmount, groupByDate, progressForDate, streakFor, timerStats } from "../../lib/stats";
import type { Activity } from "../../lib/types";
import { ActivityEditorSheet } from "../../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../../components/tracker/DayTimeline";
import { PageHeader, Pill, StatTile } from "../../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { ErrorText, Field, Input } from "../../components/ui/field";
import { WhenField } from "../../components/tracker/WhenField";
import { cn } from "../../lib/utils";

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function MeditationPage() {
  const meditation = useLiveQuery(() => db.disciplines.get("meditation"), [], undefined);
  const activities = useLiveQuery(() => db.activities.where("disciplineId").equals("meditation").toArray(), [], []);
  const timer = useLiveQuery(() => db.activeTimers.get("active"), [], undefined);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const [now, setNow] = useState(Date.now());
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timerError, setTimerError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [pastWhen, setPastWhen] = useState(nowDateTimeValue());
  const [pastMinutes, setPastMinutes] = useState("");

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

  useEffect(() => {
    if (!timer || timer.state !== "running") return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timer?.id, timer?.state, timer?.runStartedAt, timer]);

  const elapsedMs = timer ? timerElapsedMs(timer, now) : 0;
  const targetSeconds = (progress?.target ?? 10) * 60;
  const ringProgress = Math.min(1, elapsedMs / 1000 / Math.max(1, targetSeconds));

  const announce = (message: string) => {
    setFlash(message);
    setError(null);
    setTimerError(null);
    window.setTimeout(() => setFlash((current) => (current === message ? null : current)), 3500);
  };

  const start = async () => {
    if (!meditation) return;
    try {
      await startTimer(meditation.id);
      setConfirmDiscard(false);
      setTimerError(null);
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not start the timer.");
    }
  };

  const togglePause = async () => {
    try {
      if (timer?.state === "running") await pauseTimer();
      else await resumeTimer();
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not update the timer.");
    }
  };

  const end = async () => {
    if (!timer) return;
    try {
      const activity = await saveTimerSession(timer);
      announce(`Session saved · ${formatAmount((activity.durationSec ?? 0) / 60, "min")}`);
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Could not save the session.");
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
      const startedAt = parseDateTimeInput(pastWhen);
      await createActivity({
        disciplineId: meditation.id,
        occurredAt: startedAt,
        endedAt: new Date(new Date(startedAt).getTime() + minutes * 60000).toISOString(),
        durationSec: Math.round(minutes * 60),
        unit: "min",
        source: "manual"
      });
      setPastMinutes("");
      setPastWhen(nowDateTimeValue());
      announce(`Session added · ${formatAmount(minutes, "min")}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that session.");
    }
  };

  const discard = async () => {
    if (!confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    await clearTimer();
    setConfirmDiscard(false);
    announce("Session discarded");
  };

  if (!meditation || !progress) {
    return <Card>Meditation tracking is unavailable.</Card>;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Discipline"
        title="Meditation"
        description={meditation.description}
        action={<Pill>{formatAmount(progress.target, "min")} / day</Pill>}
      />

      <GlowCard color={meditation.color} className="p-5">
        <div className="relative z-10 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative h-[146px] w-[146px] shrink-0">
            <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="64" cy="64" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
              <circle
                cx="64"
                cy="64"
                r={RADIUS}
                fill="none"
                stroke={meditation.color}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE * (1 - ringProgress)}
                style={{ transition: "stroke-dashoffset 500ms linear" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-white">{formatSeconds(elapsedMs / 1000)}</p>
              <p className={cn("mt-0.5 text-[10px]", timer?.state === "paused" ? "text-[#ffd27a]" : "text-white/35")}>
                {timer?.state === "paused" ? "Paused" : timer ? "Running" : `Target ${formatAmount(progress.target, "min")}`}
              </p>
            </div>
          </div>

          <div className="w-full min-w-0 flex-1 sm:pl-6">
            <div className="flex items-center justify-center gap-2 sm:justify-start">
              <Pill tone={progress.met ? "success" : "neutral"}>
                {progress.met ? <><Check size={10} /> Today's target met</> : `${formatAmount(progress.current, "min")} today`}
              </Pill>
              <Pill tone="neutral">{streak.count} {streak.unit === "week" ? "wk" : "day"} streak</Pill>
            </div>
            <h2 className="mt-3 text-center text-[19px] font-semibold tracking-tight text-white sm:text-left">
              {timer ? "Stay with the breath." : "A few quiet minutes, repeated."}
            </h2>
            <p className="mt-1 text-center text-[11.5px] leading-5 text-white/40 sm:text-left">
              {timer
                ? `Started at ${formatTime(timer.sessionStartedAt)}. Elapsed time uses stored timestamps, so locking the screen or closing the app does not lose it.`
                : "Start, pause, resume and end. Sessions are only saved when you choose to."}
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
              {!timer ? (
                <Button onClick={() => void start()}>
                  <Play size={15} /> Start session
                </Button>
              ) : (
                <>
                  <Button onClick={() => void togglePause()} variant="secondary">
                    {timer.state === "running" ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Resume</>}
                  </Button>
                  <Button onClick={() => void end()}>
                    <Square size={14} /> End & save
                  </Button>
                  <Button onClick={() => void discard()} variant={confirmDiscard ? "danger" : "ghost"} size="md">
                    <Trash2 size={14} /> {confirmDiscard ? "Confirm discard" : "Discard"}
                  </Button>
                </>
              )}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] text-white/35">
                <span>Today</span>
                <span>{formatAmount(progress.current, "min")} / {formatAmount(progress.target, "min")}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${progress.pct}%`, backgroundColor: meditation.color }} />
              </div>
            </div>
          </div>
        </div>
        <div aria-live="polite" className={cn("relative z-10 mt-3 min-h-5 text-center text-[11px] sm:text-left", flash ? "text-[#cfc2ff]" : "text-transparent")}>
          {flash ?? "."}
        </div>
        <ErrorText>{timerError}</ErrorText>
      </GlowCard>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Log a session you already did"
          description="Sat for ten minutes before you opened the app? Add it with the time it started."
        />
        <div className="mt-3 grid gap-3 sm:grid-cols-[1.4fr_0.6fr]">
          <WhenField value={pastWhen} onChange={setPastWhen} label="Started at" />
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
        <div className="mt-3 flex justify-end">
          <Button size="sm" variant="secondary" onClick={() => void logPast()}>
            Add past session
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
      </Card>

      <div className="grid grid-cols-3 gap-2">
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
            <p className="mb-1 text-[10.5px] font-medium uppercase tracking-[0.12em] text-white/30">Today · {formatShortDate(today)}</p>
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
                <p className="mb-1 text-[10.5px] font-medium uppercase tracking-[0.12em] text-white/30">{relativeDayLabel(key)}</p>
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
