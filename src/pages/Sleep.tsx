import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Moon, Sunrise } from "lucide-react";
import { db } from "../lib/db";
import { formatMinutes, formatSeconds, formatShortDate, formatTime, relativeDayLabel, toDateKey, todayKey } from "../lib/date";
import { cancelSleepSession, createActivity, finishSleepSession, startSleepSession } from "../lib/repo";
import { requestAlertPermission, successFeedback, tapFeedback } from "../lib/alerts";
import { useLogWhen } from "../lib/useLogWhen";
import { useLogIntent } from "../lib/logIntent";
import { buildSleepNights, groupByDate, sleepStats } from "../lib/stats";
import type { Activity, Discipline } from "../lib/types";
import { ActivityEditorSheet } from "../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../components/tracker/DayTimeline";
import { WhenField } from "../components/tracker/WhenField";
import { PageHeader, Pill, StatTile } from "../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ErrorText } from "../components/ui/field";
import { useToast } from "../components/ui/toast";
import { cn } from "../lib/utils";

export function SleepPage() {
  const sleepDiscipline = useLiveQuery(() => db.disciplines.get("sleep"), [], undefined);
  const wakeDiscipline = useLiveQuery(() => db.disciplines.get("wake"), [], undefined);
  const activities = useLiveQuery(
    () => db.activities.where("disciplineId").anyOf("sleep", "wake").toArray(),
    [],
    []
  );
  const toast = useToast();
  const [editing, setEditing] = useState<Activity | null>(null);
  const active = useLiveQuery(() => db.activeSleep.get("active"), [], undefined);
  const bedWhen = useLogWhen();
  const wakeWhen = useLogWhen();
  const wakeTrackWhen = useLogWhen();
  const [now, setNow] = useState(Date.now());
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useLogIntent(Boolean(sleepDiscipline));

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const bump = () => setNow(Date.now());
    document.addEventListener("visibilitychange", bump);
    window.addEventListener("focus", bump);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", bump);
      window.removeEventListener("focus", bump);
    };
  }, [active?.startedAt, active]);

  useEffect(() => {
    setConfirmCancel(false);
  }, [active?.startedAt]);

  const sleepEvents = useMemo(() => activities.filter((activity) => activity.disciplineId === "sleep"), [activities]);
  const wakeEvents = useMemo(() => activities.filter((activity) => activity.disciplineId === "wake"), [activities]);
  const stats = useMemo(() => sleepStats(sleepEvents, wakeEvents), [sleepEvents, wakeEvents]);
  const nights = useMemo(() => buildSleepNights(sleepEvents, wakeEvents), [sleepEvents, wakeEvents]);
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => {
    const map = new Map<string, Discipline>();
    if (sleepDiscipline) map.set(sleepDiscipline.id, sleepDiscipline);
    if (wakeDiscipline) map.set(wakeDiscipline.id, wakeDiscipline);
    return map;
  }, [sleepDiscipline, wakeDiscipline]);

  const log = async (discipline: Discipline | undefined, at: string, label: string, reset: () => void) => {
    if (!discipline || busy) {
      if (!discipline) setError("Enable the Sleep or Wake up discipline first.");
      return;
    }
    setBusy(true);
    tapFeedback();
    try {
      const activity = await createActivity({
        disciplineId: discipline.id,
        occurredAt: at,
        value: 1,
        unit: discipline.unit,
        source: "manual"
      });
      reset();
      setError(null);
      successFeedback();
      toast(`${label} · ${formatShortDate(activity.localDate)} ${formatTime(activity.occurredAt)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that moment.");
    } finally {
      setBusy(false);
    }
  };

  const startBedtime = async () => {
    if (busy) return;
    setBusy(true);
    tapFeedback();
    try {
      const session = await startSleepSession(new Date());
      void requestAlertPermission();
      setError(null);
      toast(`Bedtime started · ${formatTime(session.startedAt)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start bedtime tracking.");
    } finally {
      setBusy(false);
    }
  };

  const endSleep = async (wakeAt: Date | string, reset: () => void) => {
    if (busy) return;
    setBusy(true);
    try {
      const activity = await finishSleepSession(wakeAt);
      reset();
      setError(null);
      successFeedback();
      toast(`Sleep saved · ${formatMinutes((activity.durationSec ?? 0) / 60)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that sleep entry.");
    } finally {
      setBusy(false);
    }
  };

  const cancelBedtime = async () => {
    if (!active || busy) return;
    if (!confirmCancel) {
      setConfirmCancel(true);
      return;
    }
    setBusy(true);
    try {
      await cancelSleepSession();
      setConfirmCancel(false);
      toast("Sleep tracking canceled");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel sleep tracking.");
    } finally {
      setBusy(false);
    }
  };

  const activeElapsedSec = active ? Math.max(0, (now - new Date(active.startedAt).getTime()) / 1000) : 0;
  const last = stats.lastNight;
  const peak = Math.max(9 * 60, ...nights.slice(-14).map((night) => night.minutes));
  const recentNights = [...nights].slice(-14).reverse();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Discipline"
        title="Sleep"
        description="Track your night live, or log a bedtime and wake-up you remember. Duration comes from those two moments."
        action={
          <Pill tone={last ? "success" : "neutral"}>
            {last ? <><Check size={10} /> {formatMinutes(last.minutes)}</> : "No nights yet"}
          </Pill>
        }
      />

      <GlowCard color="#8b8cf7" className="p-4 sm:p-5">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1 basis-[12rem]">
            <p className="flex items-center gap-1.5 text-[11px] text-white/45">
              <Moon size={11} /> Most recent night
            </p>
            <p className="mt-1 break-words text-[32px] font-semibold leading-tight tracking-[-0.03em] text-white">
              {last ? formatMinutes(last.minutes) : "—"}
            </p>
            <p className="mt-1.5 text-[11.5px] text-white/40">
              {last
                ? `${formatTime(last.bed)} → ${formatTime(last.wake)} · woke ${relativeDayLabel(last.date).toLowerCase()}`
                : "Log a bedtime and a wake-up to see a duration."}
            </p>
          </div>
          <div className="flex max-w-full flex-wrap gap-x-4 gap-y-2 sm:text-right">
            <div className="min-w-0">
              <p className="text-[10px] leading-snug text-white/35">Avg bed</p>
              <p className="break-words text-[13px] font-medium leading-snug text-white/80">{stats.avgBedtime}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] leading-snug text-white/35">Avg wake</p>
              <p className="break-words text-[13px] font-medium leading-snug text-white/80">{stats.avgWake}</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-5 flex h-20 items-end gap-1">
          {(recentNights.length ? [...recentNights].reverse() : []).map((night) => (
            <div key={`${night.bed}-${night.wake}`} className="group flex flex-1 flex-col items-center gap-1" title={`${formatShortDate(night.date)} · ${formatMinutes(night.minutes)}`}>
              <div
                className="w-full max-w-[26px] rounded-t-md bg-gradient-to-t from-[#5b5ce0] to-[#a5a6ff] transition-opacity group-hover:opacity-80"
                style={{ height: `${Math.max(6, Math.round((night.minutes / peak) * 64))}px` }}
              />
            </div>
          ))}
          {!recentNights.length ? (
            <div className="flex h-full w-full items-center justify-center rounded-xl border border-dashed border-white/[0.09] text-[11.5px] text-white/30">
              Your nights will chart here.
            </div>
          ) : null}
        </div>
      </GlowCard>

      <Card className={cn("p-4 sm:p-5", active && "border-[#8b8cf7]/30 bg-[#8b8cf7]/[0.06]")}>
        <SectionHeader
          title={active ? "Sleep tracking active" : "Track tonight's sleep"}
          description={
            active
              ? "Kivo keeps a live notification with the time elapsed until you stop."
              : "Start bedtime when you go to sleep, then tap I'm awake when you wake up."
          }
          action={active ? <Pill tone="success"><Moon size={10} /> Live</Pill> : null}
        />
        {active ? (
          <div className="mt-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-[11rem]">
                <p className="text-[11px] text-white/45">Elapsed</p>
                <p
                  className="mt-1 break-words text-[34px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-white"
                  aria-label="Elapsed sleep time"
                >
                  {formatSeconds(activeElapsedSec)}
                </p>
                <p className="mt-1.5 text-[11.5px] leading-5 text-white/40">
                  Bedtime {formatTime(active.startedAt)} · {formatShortDate(toDateKey(new Date(active.startedAt)))}
                </p>
              </div>
              <Button onClick={() => void endSleep(new Date(), () => undefined)} disabled={busy}>
                <Sunrise size={14} /> I'm awake
              </Button>
            </div>

            <div className="mt-4 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
              <p className="text-[12px] font-medium text-white/75">Forgot to stop tracking?</p>
              <p className="mt-0.5 text-[11px] leading-4 text-white/35">
                Enter your actual wake-up time. Kivo saves bedtime, wake-up time and total duration as one sleep entry.
              </p>
              <div className="mt-3">
                <WhenField value={wakeTrackWhen.value} onChange={wakeTrackWhen.setValue} label="Woke up at" />
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void endSleep(wakeTrackWhen.at(), wakeTrackWhen.reset)}
                >
                  <Sunrise size={13} /> Save wake-up time
                </Button>
              </div>
            </div>

            <div className="mt-3 flex justify-end">
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void cancelBedtime()}>
                {confirmCancel ? "Confirm cancel" : "Cancel tracking"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 basis-[13rem] text-[11.5px] leading-5 text-white/40">
              Start bedtime when you go to sleep. Kivo keeps the time in your notification panel, even when the app is in the background.
            </p>
            <Button onClick={() => void startBedtime()} disabled={busy}>
              <Moon size={14} /> Start bedtime
            </Button>
          </div>
        )}
      </Card>

      <div className="stat-grid-4">
        <StatTile label="Nights tracked" value={stats.nights} />
        <StatTile label="Average" value={stats.avgMinutes != null ? formatMinutes(stats.avgMinutes) : "—"} />
        <StatTile label="Shortest" value={stats.shortestMinutes != null ? formatMinutes(stats.shortestMinutes) : "—"} />
        <StatTile label="Longest" value={stats.longestMinutes != null ? formatMinutes(stats.longestMinutes) : "—"} />
      </div>

      <Card className="p-4 sm:p-5" data-log-form>
        <SectionHeader
          title="Log a night"
          description="Save bedtime and wake up here. The duration is the gap between the two."
        />

        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.06] bg-black/10 p-3">
            <p className="mb-3 flex items-center gap-1.5 text-[12px] font-medium text-white/75">
              <Moon size={13} className="text-[#8b8cf7]/80" /> Went to bed
            </p>
            <WhenField value={bedWhen.value} onChange={bedWhen.setValue} label="Bedtime" hint="Last night counts too." />
            <div className="mt-3 flex justify-end">
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void log(sleepDiscipline, bedWhen.at(), "Bedtime saved", bedWhen.reset)}>
                Save bedtime
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-black/10 p-3">
            <p className="mb-3 flex items-center gap-1.5 text-[12px] font-medium text-white/75">
              <Sunrise size={13} className="text-[#f2b544]/80" /> Woke up
            </p>
            <WhenField value={wakeWhen.value} onChange={wakeWhen.setValue} label="Wake time" hint="The moment you got up." />
            <div className="mt-3 flex justify-end">
              <Button size="sm" disabled={busy} onClick={() => void log(wakeDiscipline, wakeWhen.at(), "Wake-up saved", wakeWhen.reset)}>
                Save wake-up
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <ErrorText>{error}</ErrorText>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Recent nights"
          description="Tap any entry to fix its time."
          action={<Pill>{nights.length} paired</Pill>}
        />
        <div className="mt-3 space-y-1">
          {recentNights.length ? (
            recentNights.map((night) => (
              <div key={`${night.bed}-${night.wake}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                <div className="min-w-0 flex-1 basis-[9rem]">
                  <p className="text-[12px] font-medium leading-snug text-white/80">{relativeDayLabel(night.date)}</p>
                  <p className="text-[10.5px] text-white/35">
                    {formatTime(night.bed)} → {formatTime(night.wake)}
                  </p>
                </div>
                <span className="shrink-0 text-[12.5px] font-medium text-[#b9baff]">{formatMinutes(night.minutes)}</span>
              </div>
            ))
          ) : (
            <p className="text-[12px] leading-5 text-white/30">
              A night appears once it has both a bedtime and a wake-up.
            </p>
          )}
        </div>

        <div className="mt-5 border-t border-white/[0.06] pt-4">
          <SectionHeader title="Today's entries" description="Both moments live in the same timeline as everything else." />
          <div className="mt-2">
            <DayTimeline
              activities={grouped.get(todayKey()) ?? []}
              disciplinesById={disciplinesById}
              onSelect={setEditing}
              emptyLabel="Nothing logged today yet."
            />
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
