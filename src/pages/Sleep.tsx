import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Moon, Sunrise } from "lucide-react";
import { db } from "../lib/db";
import { formatMinutes, formatShortDate, formatTime, nowDateTimeValue, parseDateTimeInput, relativeDayLabel, todayKey } from "../lib/date";
import { createActivity } from "../lib/repo";
import { buildSleepNights, groupByDate, sleepStats } from "../lib/stats";
import type { Activity, Discipline } from "../lib/types";
import { ActivityEditorSheet } from "../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../components/tracker/DayTimeline";
import { WhenField } from "../components/tracker/WhenField";
import { PageHeader, Pill, StatTile } from "../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ErrorText } from "../components/ui/field";
import { cn } from "../lib/utils";

export function SleepPage() {
  const sleepDiscipline = useLiveQuery(() => db.disciplines.get("sleep"), [], undefined);
  const wakeDiscipline = useLiveQuery(() => db.disciplines.get("wake"), [], undefined);
  const activities = useLiveQuery(
    () => db.activities.where("disciplineId").anyOf("sleep", "wake").toArray(),
    [],
    []
  );
  const [editing, setEditing] = useState<Activity | null>(null);
  const [bedWhen, setBedWhen] = useState(nowDateTimeValue());
  const [wakeWhen, setWakeWhen] = useState(nowDateTimeValue());
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const announce = (message: string) => {
    setFlash(message);
    setError(null);
    window.setTimeout(() => setFlash((current) => (current === message ? null : current)), 3500);
  };

  const log = async (discipline: Discipline | undefined, when: string, label: string) => {
    if (!discipline || busy) {
      if (!discipline) setError("Enable the Sleep or Wake up discipline first.");
      return;
    }
    setBusy(true);
    try {
      const activity = await createActivity({
        disciplineId: discipline.id,
        occurredAt: parseDateTimeInput(when),
        value: 1,
        unit: discipline.unit,
        source: "manual"
      });
      announce(`${label} · ${formatShortDate(activity.localDate)} ${formatTime(activity.occurredAt)}`);
      if (discipline.id === "sleep") setBedWhen(nowDateTimeValue());
      else setWakeWhen(nowDateTimeValue());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that moment.");
    } finally {
      setBusy(false);
    }
  };

  const last = stats.lastNight;
  const peak = Math.max(9 * 60, ...nights.slice(-14).map((night) => night.minutes));
  const recentNights = [...nights].slice(-14).reverse();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Discipline"
        title="Sleep"
        description="Log when you went to bed and when you woke up. Duration comes from those two moments."
        action={
          <Pill tone={last ? "success" : "neutral"}>
            {last ? <><Check size={10} /> {formatMinutes(last.minutes)}</> : "No nights yet"}
          </Pill>
        }
      />

      <GlowCard color="#8b8cf7" className="p-5">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.16em] text-white/35">
              <Moon size={11} /> Most recent night
            </p>
            <p className="mt-1 text-[32px] font-semibold leading-none tracking-[-0.03em] text-white">
              {last ? formatMinutes(last.minutes) : "—"}
            </p>
            <p className="mt-1.5 text-[11.5px] text-white/40">
              {last
                ? `${formatTime(last.bed)} → ${formatTime(last.wake)} · woke ${relativeDayLabel(last.date).toLowerCase()}`
                : "Log a bedtime and a wake-up to see a duration."}
            </p>
          </div>
          <div className="flex gap-4 text-right">
            <div>
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-white/30">Avg bed</p>
              <p className="text-[13px] font-medium text-white/80">{stats.avgBedtime}</p>
            </div>
            <div>
              <p className="text-[9.5px] uppercase tracking-[0.1em] text-white/30">Avg wake</p>
              <p className="text-[13px] font-medium text-white/80">{stats.avgWake}</p>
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

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile label="Nights tracked" value={stats.nights} />
        <StatTile label="Average" value={stats.avgMinutes != null ? formatMinutes(stats.avgMinutes) : "—"} />
        <StatTile label="Shortest" value={stats.shortestMinutes != null ? formatMinutes(stats.shortestMinutes) : "—"} />
        <StatTile label="Longest" value={stats.longestMinutes != null ? formatMinutes(stats.longestMinutes) : "—"} />
      </div>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Log a night"
          description="Save bedtime and wake up here. The duration is the gap between the two."
        />

        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.06] bg-black/10 p-3">
            <p className="mb-3 flex items-center gap-1.5 text-[12px] font-medium text-white/75">
              <Moon size={13} className="text-[#8b8cf7]/80" /> Went to bed
            </p>
            <WhenField value={bedWhen} onChange={setBedWhen} label="Bedtime" hint="Last night counts too." />
            <div className="mt-3 flex justify-end">
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void log(sleepDiscipline, bedWhen, "Bedtime saved")}>
                Save bedtime
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-black/10 p-3">
            <p className="mb-3 flex items-center gap-1.5 text-[12px] font-medium text-white/75">
              <Sunrise size={13} className="text-[#f2b544]/80" /> Woke up
            </p>
            <WhenField value={wakeWhen} onChange={setWakeWhen} label="Wake time" hint="The moment you got up." />
            <div className="mt-3 flex justify-end">
              <Button size="sm" disabled={busy} onClick={() => void log(wakeDiscipline, wakeWhen, "Wake-up saved")}>
                Save wake-up
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <div aria-live="polite" className={cn("min-h-5 text-center text-[11px]", flash ? "text-[#b9baff]" : "text-transparent")}>
        {flash ?? "."}
      </div>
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
              <div key={`${night.bed}-${night.wake}`} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-white/80">{relativeDayLabel(night.date)}</p>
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
