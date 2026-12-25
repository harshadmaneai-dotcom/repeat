import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { addDays } from "date-fns";
import { db } from "../lib/db";
import { formatMinutes, fromDateKey, lastNDays, toDateKey, todayKey } from "../lib/date";
import { withoutSleepCompanion } from "../lib/nav";
import { dailyTargetDisciplines, isJustTrackDiscipline, normalizeQuickLog } from "../lib/quickLog";
import {
  dailySeries,
  generalStats,
  groupByDate,
  isQuitDiscipline,
  quitDayStatus,
  quitStartKey,
  sleepStats
} from "../lib/stats";
import { ActivityHeatmap } from "../components/ui/activity-heatmap";
import { PageHeader, SegmentedControl, StatTile } from "../components/ui/misc";
import { Card, SectionHeader } from "../components/ui/card";
import { DisciplineStatCard } from "../components/stats/DisciplineStatCard";

type Range = "30" | "90" | "365";

export function StatsPage() {
  const today = todayKey();
  const [range, setRange] = useState<Range>("90");
  const [filter, setFilter] = useState<string>("all");
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const quickLogSetting = useLiveQuery(() => db.settings.get("quickLog"), [], undefined);

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const days = Number(range);
  const keys = lastNDays(days);
  const from = keys[0]!;
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const enabled = withoutSleepCompanion(
    disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt)
  );
  const quickLogPrefs = normalizeQuickLog(quickLogSetting?.value);
  const dailyTargets = dailyTargetDisciplines(enabled, quickLogPrefs);
  const general = generalStats(dailyTargets, grouped, activities, from, today, today, weekStartsOn);
  const selected = filter === "all" ? null : enabled.find((discipline) => discipline.id === filter) ?? null;
  const heatmapData = useMemo(() => {
    if (selected && isQuitDiscipline(selected)) {
      const start = quitStartKey(selected);
      let cursor = from < start ? start : from;
      const points: { date: string; value: number }[] = [];
      while (cursor <= today) {
        if (quitDayStatus(selected, grouped, cursor, today) === "success") points.push({ date: cursor, value: 1 });
        cursor = toDateKey(addDays(fromDateKey(cursor), 1));
      }
      return points;
    }
    return dailySeries(activities, from, today, selected?.id).filter((point) => point.value > 0);
  }, [activities, from, today, selected, grouped]);
  const heatUnit = selected ? (isQuitDiscipline(selected) ? "clean day" : selected.unit) : "entries";
  const booksCompleted = books.filter((book) => book.status === "completed").length;
  const sleepActivities = activities.filter((activity) => activity.disciplineId === "sleep");
  const wakeActivities = activities.filter((activity) => activity.disciplineId === "wake");
  const sleep = sleepStats(sleepActivities, wakeActivities);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Progress, not perfection"
        title="Statistics"
        description="Each discipline keeps its own rules. History stays scored against the target that was active then."
        action={
          <SegmentedControl
            label="Date range"
            value={range}
            onChange={setRange}
            options={[
              { value: "30", label: "30d" },
              { value: "90", label: "90d" },
              { value: "365", label: "1y" }
            ]}
          />
        }
      />

      <div className="stat-grid-4">
        <StatTile label="Active days" value={general.activeDays} note={`of ${days}`} />
        <StatTile label="Current streak" value={`${general.streak} ${general.streak === 1 ? "day" : "days"}`} color="#b98cff" />
        <StatTile label="Avg consistency" value={`${general.consistencyPct}%`} />
        <StatTile label="Targets met today" value={`${general.targetsMetToday}/${general.activeDisciplines}`} />
      </div>

      {sleep.nights > 0 ? (
        <Card className="p-4 sm:p-5">
          <SectionHeader
            title="Sleep"
            description="Paired bedtimes and wake-ups. A bedtime after midnight belongs to the night that follows."
            action={<span className="text-[11px] text-white/40">{sleep.nights} nights</span>}
          />
          <div className="stat-grid-4 mt-3">
            <StatTile label="Average" value={sleep.avgMinutes != null ? formatMinutes(sleep.avgMinutes) : "—"} />
            <StatTile label="Bedtime" value={sleep.avgBedtime} />
            <StatTile label="Wake up" value={sleep.avgWake} />
            <StatTile label="Shortest" value={sleep.shortestMinutes != null ? formatMinutes(sleep.shortestMinutes) : "—"} />
          </div>
        </Card>
      ) : null}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHeader title="Consistency heatmap" description="One square per day. Switch to weekdays or months for another cut." />
          <select
            aria-label="Filter heatmap by discipline"
            className="field w-full py-1.5 text-[12px] sm:w-auto sm:max-w-[13rem]"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">All disciplines</option>
            {enabled.map((discipline) => (
              <option key={discipline.id} value={discipline.id}>{discipline.name}</option>
            ))}
          </select>
        </div>
        <div className="mt-4">
          <ActivityHeatmap
            data={heatmapData}
            days={days}
            endDate={today}
            unit={heatUnit}
            color={selected?.color ?? "#7a2ff2"}
            cellSize={11}
            defaultView="calendar"
          />
        </div>
      </Card>

      <section>
        <SectionHeader title="By discipline" description="Different tracking methods, different measures of consistency." className="mb-3" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {enabled.map((discipline) => (
            <DisciplineStatCard
              key={discipline.id}
              discipline={discipline}
              activities={activities}
              grouped={grouped}
              from={from}
              today={today}
              days={days}
              weekStartsOn={weekStartsOn}
              booksCompleted={booksCompleted}
              justTrack={isJustTrackDiscipline(quickLogPrefs, discipline.id)}
            />
          ))}
        </div>
      </section>

      <p className="pb-2 text-center text-[10.5px] text-white/20">
        Consistency beats intensity. Don't chase perfect days — build repeatable ones.
      </p>
    </div>
  );
}
