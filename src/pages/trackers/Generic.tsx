import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Pause, Play, Plus, Square } from "lucide-react";
import { db } from "../../lib/db";
import { formatDate, formatSeconds, formatShortDate, formatTime, lastNDays, relativeDayLabel, todayKey } from "../../lib/date";
import { requestAlertPermission, successFeedback, tapFeedback } from "../../lib/alerts";
import { useLogWhen } from "../../lib/useLogWhen";
import { useLogIntent } from "../../lib/logIntent";
import { createActivity, pauseTimer, resumeTimer, saveTimerSession, startTimer, timerElapsedMs } from "../../lib/repo";
import { formatAmount, groupByDate, isQuitDiscipline, measureOf, progressForDate, quitActionLabel, quitHabitName, quitRunLabel, quitStats, streakFor } from "../../lib/stats";
import type { Activity } from "../../lib/types";
import { ActivityEditorSheet } from "../../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../../components/tracker/DayTimeline";
import { WhenField } from "../../components/tracker/WhenField";
import { PageHeader, Pill, StatTile } from "../../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { ErrorText, Field, Input, Textarea } from "../../components/ui/field";
import { Progress } from "../../components/ui/progress";
import { useToast } from "../../components/ui/toast";
import { cn } from "../../lib/utils";

export function DisciplineTrackerPage() {
  const { id = "" } = useParams();
  const discipline = useLiveQuery(() => db.disciplines.get(id), [id], undefined);
  const activities = useLiveQuery(() => db.activities.where("disciplineId").equals(id).toArray(), [id], []);
  const timer = useLiveQuery(() => db.activeTimers.get("active"), [], undefined);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [amount, setAmount] = useState("");
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const toast = useToast();
  const when = useLogWhen();
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useLogIntent(Boolean(discipline));

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const today = todayKey();
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => (discipline ? new Map([[discipline.id, discipline]]) : new Map()), [discipline]);
  const progress = discipline ? progressForDate(discipline, grouped, today, weekStartsOn) : null;
  const quitting = discipline ? isQuitDiscipline(discipline) : false;
  const quit = discipline && quitting ? quitStats(discipline, grouped, today) : null;
  const habit = discipline && quitting ? quitHabitName(discipline) : "";
  const streak = discipline ? streakFor(discipline, grouped, today, weekStartsOn) : { count: 0, unit: "day" as const };
  const recentKeys = lastNDays(30);
  const historyDays = [...grouped.keys()].filter((key) => key < today && key >= recentKeys[0]!).sort((a, b) => b.localeCompare(a)).slice(0, 7);
  const totalMeasure = activities.filter((activity) => activity.localDate >= recentKeys[0]!).reduce((sum, activity) => sum + measureOf(activity), 0);
  const activeDays = new Set(activities.filter((activity) => activity.localDate >= recentKeys[0]!).map((activity) => activity.localDate)).size;
  const ownTimer = timer && timer.disciplineId === id ? timer : null;
  const otherTimer = timer && timer.disciplineId !== id ? timer : null;

  useEffect(() => {
    if (!ownTimer || ownTimer.state !== "running") return;
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(tick);
  }, [ownTimer?.id, ownTimer?.state, ownTimer?.runStartedAt, ownTimer]);

  const log = async () => {
    if (!discipline || busy) return;
    setBusy(true);
    setError(null);
    try {
      const logOnly = isQuitDiscipline(discipline);
      const value = logOnly
        ? 1
        : discipline.tracking === "numeric" || discipline.tracking === "custom"
          ? Number(amount)
          : discipline.tracking === "event" || discipline.tracking === "moment"
            ? 1
            : null;
      if (value != null && (!Number.isFinite(value) || value <= 0)) throw new Error("Enter an amount greater than zero.");
      const durationSec = !logOnly && discipline.tracking === "duration" && minutes ? Math.round(Number(minutes) * 60) : null;
      if (!logOnly && discipline.tracking === "duration" && !durationSec) throw new Error("Enter how many minutes this took.");
      await createActivity({
        disciplineId: discipline.id,
        occurredAt: when.at(),
        value,
        durationSec,
        unit: logOnly ? "log" : discipline.unit,
        note: note.trim() || null,
        source: "manual"
      });
      when.reset();
      successFeedback();
      setAmount("");
      setMinutes("");
      setNote("");
      toast(logOnly ? `Logged · ${quitHabitName(discipline)}` : "Logged");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log that activity.");
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (!discipline) return;
    tapFeedback();
    try {
      await startTimer(discipline.id);
      void requestAlertPermission();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the timer.");
    }
  };

  const togglePause = async () => {
    tapFeedback();
    try {
      if (ownTimer?.state === "running") await pauseTimer();
      else await resumeTimer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the timer.");
    }
  };

  const end = async () => {
    if (!ownTimer) return;
    try {
      const activity = await saveTimerSession(ownTimer);
      successFeedback();
      toast(`Saved · ${formatAmount((activity.durationSec ?? 0) / 60, "min")}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the session.");
    }
  };

  if (!discipline) {
    return <Card>That discipline was not found.</Card>;
  }

  if (!progress) {
    return <Card>Progress is unavailable.</Card>;
  }

  const elapsedMs = ownTimer ? timerElapsedMs(ownTimer, now) : 0;
  const isTimer = discipline.tracking === "timer";
  const isNumeric = discipline.tracking === "numeric" || discipline.tracking === "custom";
  const isEvent = discipline.tracking === "event";
  const isDuration = discipline.tracking === "duration";
  const isMoment = discipline.tracking === "moment";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={quitting ? "Quit a habit" : "Discipline"}
        title={discipline.name}
        description={discipline.description}
        action={<Pill tone={quitting ? "warning" : "neutral"}>{quitting ? "Only log when it happens" : progress.targetLabel}</Pill>}
      />

      <GlowCard color={discipline.color} className="p-4 sm:p-5">
        {quit ? (
          <>
            <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-[12rem]">
                <p className="text-[11px] text-white/45">
                  {quit.todayStatus === "logged" ? "Today · logged" : "Today · in progress"}
                </p>
                <p className="mt-1 break-words text-[32px] font-semibold leading-tight tracking-[-0.03em] text-white">
                  {quitRunLabel(quit.streak, habit)}
                </p>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/40">
                  Tracking since {formatDate(quit.startKey)} · {quit.todayStatus === "logged"
                    ? `best run ${quitRunLabel(quit.bestStreak, habit)}`
                    : `best ${quitRunLabel(quit.bestStreak, habit)}`}
                </p>
              </div>
              <Pill tone={quit.todayStatus === "logged" ? "warning" : "neutral"}>
                {quit.todayStatus === "logged" ? "Logged today" : "In progress"}
              </Pill>
            </div>
            <Progress value={quit.cleanPct} color={discipline.color} className="relative z-10 mt-4" height={6} />
            <p className="relative z-10 mt-2 text-[10.5px] text-white/35">
              {quit.cleanDays} clean {quit.cleanDays === 1 ? "day" : "days"} · {quit.slips} {quit.slips === 1 ? "log" : "logs"} · {quit.cleanPct}% of finished days clean
            </p>
          </>
        ) : (
          <>
            <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-[12rem]">
                <p className="text-[11px] text-white/45">
                  {progress.period === "daily" ? "Today" : "This week"}
                </p>
                <p className="mt-1 break-words text-[32px] font-semibold leading-tight tracking-[-0.03em] text-white">
                  {isMoment ? (
                    progress.met ? "Logged" : "Not yet"
                  ) : (
                    <>
                      {formatAmount(progress.current, progress.unit)}
                      <span className="whitespace-nowrap text-[14px] font-normal text-white/35"> of {formatAmount(progress.target, progress.unit)}</span>
                    </>
                  )}
                </p>
                <p className="mt-1.5 text-[11.5px] text-white/40">{streak.count}-{streak.unit === "week" ? "week" : "day"} streak</p>
              </div>
              <Pill tone={progress.met ? "success" : "neutral"}>
                {progress.met ? <><Check size={10} /> Target met</> : `${progress.pct}%`}
              </Pill>
            </div>
            <Progress value={progress.pct} color={discipline.color} className="relative z-10 mt-4" height={6} />
          </>
        )}
      </GlowCard>

      {isTimer ? (
        <Card className="p-4 sm:p-5" data-log-form>
          <SectionHeader title="Timer" description="Start, pause and end. Elapsed time comes from stored timestamps." />
          {otherTimer ? (
            <p className="mt-3 rounded-xl border border-[#f2b544]/20 bg-[#f2b544]/10 px-3 py-2 text-[12px] text-[#ffd27a]">
              Another timer is already running. End that session before starting this one.
            </p>
          ) : (
            <>
              <p className="mt-4 text-center text-[40px] font-semibold tabular-nums tracking-[-0.02em] text-white">{formatSeconds(elapsedMs / 1000)}</p>
              <p className="text-center text-[10.5px] text-white/30">
                {ownTimer ? `${ownTimer.state === "paused" ? "Paused" : "Running"} · started ${formatTime(ownTimer.sessionStartedAt)}` : "No session in progress"}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {!ownTimer ? (
                  <Button onClick={() => void start()}><Play size={15} /> Start</Button>
                ) : (
                  <>
                    <Button variant="secondary" onClick={() => void togglePause()}>
                      {ownTimer.state === "running" ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Resume</>}
                    </Button>
                    <Button onClick={() => void end()}><Square size={14} /> End & save</Button>
                  </>
                )}
              </div>
            </>
          )}
          <ErrorText>{error}</ErrorText>
        </Card>
      ) : quit ? (
        <Card className="p-4 sm:p-5" data-log-form>
          <SectionHeader
            title={quitActionLabel(discipline)}
            description="Only log it when it actually happens. A finished day with no log counts as clean automatically."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <WhenField value={when.value} onChange={when.setValue} label="When did it happen" />
            </div>
            <Field label="Note (optional)" className="sm:col-span-2">
              <Input value={note} placeholder={`What happened with ${habit}?`} onChange={(event) => setNote(event.target.value)} />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 text-[10.5px] leading-relaxed text-white/35">
              Pick today, or any past day, to log {habit} when it happened. Each log breaks the run from that day. Tap a log in the history to edit or remove it.
            </p>
            <Button onClick={() => void log()} disabled={busy}>
              <Plus size={14} /> {busy ? "Saving…" : quitActionLabel(discipline)}
            </Button>
          </div>
          {error ? <ErrorText>{error}</ErrorText> : null}
        </Card>
      ) : (
        <Card className="p-4 sm:p-5" data-log-form>
          <SectionHeader
            title={isMoment ? "Log a moment" : "Log an activity"}
            description={
              isMoment
                ? "Record when it happened — including earlier today or on a past day."
                : isEvent
                  ? "One tap is enough. Adjust the time or add a note if you like."
                  : "New records are saved with the timestamp you choose."
            }
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {isNumeric ? (
              <Field label={`Amount (${discipline.unit})`}>
                <Input type="number" min="0" inputMode="decimal" value={amount} placeholder="0" onChange={(event) => setAmount(event.target.value)} />
              </Field>
            ) : null}
            {isDuration ? (
              <Field label="Duration (minutes)">
                <Input type="number" min="0" inputMode="numeric" value={minutes} placeholder="30" onChange={(event) => setMinutes(event.target.value)} />
              </Field>
            ) : null}
            <div className="sm:col-span-2">
              <WhenField value={when.value} onChange={when.setValue} label="When did it happen" />
            </div>
            <Field label={isNumeric || isDuration ? "Note (optional)" : "Description (optional)"} className={isNumeric || isDuration ? "sm:col-span-2" : ""}>
              <Input value={note} placeholder={isEvent ? "What happened?" : "Anything worth remembering"} onChange={(event) => setNote(event.target.value)} />
            </Field>
          </div>
          <div className="mt-3 flex justify-end">
            <Button onClick={() => void log()} disabled={busy}>
              <Plus size={14} /> {busy ? "Saving…" : isMoment ? "Save this time" : "Save entry"}
            </Button>
          </div>
          <ErrorText>{error}</ErrorText>
        </Card>
      )}

      {quit ? (
        <div className="stat-grid">
          <StatTile label="Current run" value={`${quit.streak} ${quit.streak === 1 ? "day" : "days"}`} />
          <StatTile label="Best run" value={`${quit.bestStreak} ${quit.bestStreak === 1 ? "day" : "days"}`} />
          <StatTile label="Clean days" value={quit.cleanDays} />
          <StatTile label="Logs" value={quit.slips} />
        </div>
      ) : (
        <div className="stat-grid">
          <StatTile label="30-day total" value={formatAmount(totalMeasure, discipline.unit)} />
          <StatTile label="Active days" value={activeDays} />
          <StatTile label="Avg per active day" value={formatAmount(activeDays ? totalMeasure / activeDays : 0, discipline.unit)} />
        </div>
      )}

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title={quitting ? "Log history" : "History"}
          description={quitting ? "Logs are editable. Days with no log count as clean days after they end." : "Every record is editable and part of the unified calendar."}
          action={<Pill>{activities.length} {quitting ? (activities.length === 1 ? "log" : "logs") : activities.length === 1 ? "entry" : "entries"}</Pill>}
        />
        <div className="mt-3 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-[10.5px] font-medium leading-snug text-white/40">Today · {formatShortDate(today)}</p>
            <DayTimeline
              activities={grouped.get(today) ?? []}
              disciplinesById={disciplinesById}
              booksById={new Map()}
              onSelect={setEditing}
              emptyLabel={quitting ? `No ${habit} logged today. Today is still in progress.` : "No activity logged today."}
            />
          </div>
          <div className="max-h-[22rem] space-y-4 overflow-y-auto pr-1">
            {historyDays.length ? historyDays.map((key) => (
              <div key={key}>
                <p className="mb-1 text-[10.5px] font-medium text-white/40">{relativeDayLabel(key)}</p>
                <DayTimeline
                  activities={grouped.get(key) ?? []}
                  disciplinesById={disciplinesById}
                  booksById={new Map()}
                  onSelect={setEditing}
                  showGaps={false}
                />
              </div>
            )) : (
              <p className="text-[12px] leading-5 text-white/30">
                {quitting ? "Past clean days count automatically. Logs will appear here, and you can edit them." : "Past days will appear here once you log an activity."}
              </p>
            )}
          </div>
        </div>
      </Card>

      <ActivityEditorSheet
        activity={editing}
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        disciplinesById={disciplinesById}
        booksById={new Map()}
      />
    </div>
  );
}
