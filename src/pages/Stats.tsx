import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowUpRight, Flame } from "lucide-react";
import { db } from "../lib/db";
import { addDays } from "date-fns";
import { fromDateKey, lastNDays, toDateKey, todayKey } from "../lib/date";
import { disciplinePath, withoutSleepCompanion } from "../lib/nav";
import {
  consistencyForRange,
  dailySeries,
  formatAmount,
  generalStats,
  groupByDate,
  isQuitDiscipline,
  mealStats,
  measureOf,
  progressForDate,
  quitDayStatus,
  quitStartKey,
  quitStats,
  readingStats,
  sleepStats,
  streakFor,
  timerStats,
  waterStats
} from "../lib/stats";
import { formatMinutes } from "../lib/date";
import { ActivityHeatmap } from "../components/ui/activity-heatmap";
import { PageHeader, Pill, SegmentedControl, StatTile } from "../components/ui/misc";
import { Card, SectionHeader } from "../components/ui/card";
import { Progress } from "../components/ui/progress";
import { DisciplineIcon } from "../components/ui/discipline-icon";
import { cn } from "../lib/utils";

type Range = "30" | "90" | "365";

export function StatsPage() {
  const today = todayKey();
  const [range, setRange] = useState<Range>("90");
  const [filter, setFilter] = useState<string>("all");
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const days = Number(range);
  const keys = lastNDays(days);
  const from = keys[0]!;
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const enabled = withoutSleepCompanion(
    disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt)
  );
  const general = generalStats(enabled, grouped, activities, from, today, today, weekStartsOn);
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
            action={<Pill>{sleep.nights} nights</Pill>}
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
          {enabled.map((discipline) => {
            const own = activities.filter((activity) => activity.disciplineId === discipline.id && activity.localDate >= from);
            const consistency = consistencyForRange(discipline, grouped, from, today, weekStartsOn);
            const streak = streakFor(discipline, grouped, today, weekStartsOn);
            const todayProgress = progressForDate(discipline, grouped, today, weekStartsOn);
            const metrics: { label: string; value: string | number }[] = [];

            const quitting = isQuitDiscipline(discipline);
            const quit = quitting ? quitStats(discipline, grouped, today) : null;

            if (quit) {
              metrics.push({ label: "Current run", value: `${quit.streak} ${quit.streak === 1 ? "day" : "days"}` });
              metrics.push({ label: "Best run", value: `${quit.bestStreak} ${quit.bestStreak === 1 ? "day" : "days"}` });
              metrics.push({ label: "Clean days", value: quit.cleanDays });
              metrics.push({ label: "Logs", value: quit.slips });
            } else if (discipline.id === "water") {
              const water = waterStats(own, days);
              metrics.push({ label: "Avg / day", value: formatAmount(water.avgDailyMl, "ml") });
              metrics.push({ label: "Best day", value: formatAmount(water.bestDayMl, "ml") });
              metrics.push({ label: "Total", value: formatAmount(water.totalMl, "ml") });
            } else if (discipline.id === "meals") {
              const meals = mealStats(own);
              metrics.push({ label: "Meals / active day", value: meals.avgPerActiveDay.toFixed(1) });
              metrics.push({ label: "Avg gap", value: meals.avgIntervalMinutes ? formatAmount(meals.avgIntervalMinutes, "min") : "—" });
              metrics.push({ label: "First / last", value: `${meals.avgFirst} · ${meals.avgLast}` });
            } else if (discipline.id === "meditation") {
              const meditation = timerStats(own);
              metrics.push({ label: "Total time", value: formatAmount(meditation.totalMinutes, "min") });
              metrics.push({ label: "Avg session", value: formatAmount(meditation.avgMinutes, "min") });
              metrics.push({ label: "Sessions", value: meditation.sessions });
            } else if (discipline.id === "sleep" || discipline.id === "wake") {
              metrics.push({ label: "Avg sleep", value: sleep.avgMinutes != null ? formatMinutes(sleep.avgMinutes) : "—" });
              metrics.push({ label: "Avg bed", value: sleep.avgBedtime });
              metrics.push({ label: "Avg wake", value: sleep.avgWake });
            } else if (discipline.id === "reading") {
              const reading = readingStats(own);
              metrics.push({ label: "Pages read", value: formatAmount(reading.pages, "pages") });
              metrics.push({ label: "Sessions", value: reading.sessions });
              metrics.push({ label: "Books finished", value: booksCompleted });
            } else {
              const total = own.reduce((sum, activity) => sum + measureOf(activity), 0);
              const active = new Set(own.map((activity) => activity.localDate)).size;
              metrics.push({ label: "Total", value: formatAmount(total, discipline.unit) });
              metrics.push({ label: "Entries", value: own.length });
              metrics.push({ label: "Active days", value: active });
            }

            return (
              <Card key={discipline.id} className="flex flex-col p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 basis-[9rem] items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}>
                      <DisciplineIcon name={discipline.icon} size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[13px] font-medium leading-snug text-white/85">{discipline.name}</p>
                      <p className="break-words text-[10px] leading-snug text-white/30">{todayProgress.targetLabel}</p>
                    </div>
                  </div>
                  <Pill tone={consistency.pct >= 70 ? "success" : consistency.pct >= 40 ? "warning" : "neutral"}>{consistency.pct}%</Pill>
                </div>

                <div className="mt-3">
                  <Progress value={consistency.pct} color={discipline.color} height={4} />
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] leading-snug text-white/30">
                    <span>{consistency.met} of {consistency.total} {quitting ? "finished days clean" : "targets met"}</span>
                    <span className={cn("flex items-center gap-1", streak.count > 0 && "text-white/50")}>
                      <Flame size={10} /> {streak.count} {streak.unit === "week" ? "wk" : "d"}
                    </span>
                  </div>
                </div>

                <div className="metric-grid mt-3 border-t border-white/[0.06] pt-3">
                  {metrics.map((metric) => (
                    <div key={metric.label} className="min-w-0">
                      <p className="break-words text-[9.5px] leading-snug text-white/35">{metric.label}</p>
                      <p className="mt-0.5 break-words text-[11.5px] font-medium leading-snug text-white/75">{metric.value}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words text-[10px] leading-snug text-white/25">
                    {quit ? (quit.todayStatus === "logged" ? "Logged today" : "Today · In progress") : `${formatAmount(todayProgress.current, todayProgress.unit)} today`}
                  </span>
                  <Link to={disciplinePath(discipline.id)} className="inline-flex items-center gap-1 text-[10.5px] text-white/40 transition-colors hover:text-white">
                    Open <ArrowUpRight size={11} />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <p className="pb-2 text-center text-[10.5px] text-white/20">
        Consistency beats intensity. Don't chase perfect days — build repeatable ones.
      </p>
    </div>
  );
}
