import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Pause, Play, Plus, Square } from "lucide-react";
import { db } from "../../lib/db";
import { dateTimeInputValue, formatSeconds, formatShortDate, formatTime, lastNDays, parseDateTimeInput, relativeDayLabel, todayKey } from "../../lib/date";
import { createActivity, pauseTimer, resumeTimer, saveTimerSession, startTimer, timerElapsedMs } from "../../lib/repo";
import { formatAmount, groupByDate, measureOf, progressForDate, streakFor } from "../../lib/stats";
import type { Activity } from "../../lib/types";
import { ActivityEditorSheet } from "../../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../../components/tracker/DayTimeline";
import { WhenField } from "../../components/tracker/WhenField";
import { PageHeader, Pill, StatTile } from "../../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { ErrorText, Field, Input, Textarea } from "../../components/ui/field";
import { Progress } from "../../components/ui/progress";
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
  const [when, setWhen] = useState(dateTimeInputValue(new Date().toISOString()));
  const [now, setNow] = useState(Date.now());
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const today = todayKey();
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => (discipline ? new Map([[discipline.id, discipline]]) : new Map()), [discipline]);
  const progress = discipline ? progressForDate(discipline, grouped, today, weekStartsOn) : null;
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

  const announce = (message: string) => {
    setFlash(message);
    setError(null);
    window.setTimeout(() => setFlash((current) => (current === message ? null : current)), 3500);
  };

  const log = async () => {
    if (!discipline || busy) return;
    setBusy(true);
    setError(null);
    try {
      const value =
        discipline.tracking === "numeric" || discipline.tracking === "custom"
          ? Number(amount)
          : discipline.tracking === "event" || discipline.tracking === "moment"
            ? 1
            : null;
      if (value != null && (!Number.isFinite(value) || value <= 0)) throw new Error("Enter an amount greater than zero.");
      const durationSec = discipline.tracking === "duration" && minutes ? Math.round(Number(minutes) * 60) : null;
      if (discipline.tracking === "duration" && !durationSec) throw new Error("Enter how many minutes this took.");
      await createActivity({
        disciplineId: discipline.id,
        occurredAt: parseDateTimeInput(when),
        value,
        durationSec,
        unit: discipline.unit,
        note: note.trim() || null,
        source: "manual"
      });
      announce("Logged");
      setAmount("");
      setMinutes("");
      setNote("");
      setWhen(dateTimeInputValue(new Date().toISOString()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log that activity.");
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (!discipline) return;
    try {
      await startTimer(discipline.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the timer.");
    }
  };

  const togglePause = async () => {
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
      announce(`Saved · ${formatAmount((activity.durationSec ?? 0) / 60, "min")}`);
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
        eyebrow="Discipline"
        title={discipline.name}
        description={discipline.description}
        action={<Pill>{progress.targetLabel}</Pill>}
      />

      <GlowCard color={discipline.color} className="p-5">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-white/35">
              {progress.period === "daily" ? "Today" : "This week"}
            </p>
            <p className="mt-1 text-[32px] font-semibold leading-none tracking-[-0.03em] text-white">
              {isMoment ? (
                progress.met ? "Logged" : "Not yet"
              ) : (
                <>
                  {formatAmount(progress.current, progress.unit)}
                  <span className="text-[14px] font-normal text-white/35"> of {formatAmount(progress.target, progress.unit)}</span>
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
      </GlowCard>

      {isTimer ? (
        <Card className="p-4 sm:p-5">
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
          <div aria-live="polite" className={cn("mt-3 min-h-5 text-center text-[11px]", flash ? "text-[#c4a2fb]" : "text-transparent")}>{flash ?? "."}</div>
          <ErrorText>{error}</ErrorText>
        </Card>
      ) : (
        <Card className="p-4 sm:p-5">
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
              <WhenField value={when} onChange={setWhen} label="When did it happen" />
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
          <div aria-live="polite" className={cn("mt-2 min-h-5 text-[11px]", flash ? "text-[#c4a2fb]" : "text-transparent")}>{flash ?? "."}</div>
          <ErrorText>{error}</ErrorText>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-2">
        <StatTile label="30-day total" value={formatAmount(totalMeasure, discipline.unit)} />
        <StatTile label="Active days" value={activeDays} />
        <StatTile label="Avg per active day" value={formatAmount(activeDays ? totalMeasure / activeDays : 0, discipline.unit)} />
      </div>

      <Card className="p-4 sm:p-5">
        <SectionHeader title="History" description="Every record is editable and part of the unified calendar." action={<Pill>{activities.length} entries</Pill>} />
        <div className="mt-3 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-[10.5px] font-medium uppercase tracking-[0.12em] text-white/30">Today · {formatShortDate(today)}</p>
            <DayTimeline
              activities={grouped.get(today) ?? []}
              disciplinesById={disciplinesById}
              booksById={new Map()}
              onSelect={setEditing}
              emptyLabel="No activity logged today."
            />
          </div>
          <div className="max-h-[22rem] space-y-4 overflow-y-auto pr-1">
            {historyDays.length ? historyDays.map((key) => (
              <div key={key}>
                <p className="mb-1 text-[10.5px] font-medium uppercase tracking-[0.12em] text-white/30">{relativeDayLabel(key)}</p>
                <DayTimeline
                  activities={grouped.get(key) ?? []}
                  disciplinesById={disciplinesById}
                  booksById={new Map()}
                  onSelect={setEditing}
                  showGaps={false}
                />
              </div>
            )) : (
              <p className="text-[12px] leading-5 text-white/30">Past days will appear here once you log an activity.</p>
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
