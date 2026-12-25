import { Link } from "react-router-dom";
import { ArrowUpRight, Flame } from "lucide-react";
import type { Activity, Discipline } from "../../lib/types";
import {
  consistencyForRange,
  formatAmount,
  isQuitDiscipline,
  mealStats,
  measureOf,
  progressForDate,
  quitStats,
  readingStats,
  sleepStats,
  streakFor,
  timerStats,
  waterStats
} from "../../lib/stats";
import { formatMinutes } from "../../lib/date";
import { disciplinePath } from "../../lib/nav";
import { Card } from "../ui/card";
import { Pill } from "../ui/misc";
import { Progress } from "../ui/progress";
import { DisciplineIcon } from "../ui/discipline-icon";
import { cn } from "../../lib/utils";

/**
 * One discipline's progress card. Folder views and Statistics both use this,
 * so every page measures progress with the same tracking rules and units.
 */
export function DisciplineStatCard({
  discipline,
  activities,
  grouped,
  from,
  today,
  days,
  weekStartsOn,
  booksCompleted,
  justTrack = false
}: {
  discipline: Discipline;
  activities: Activity[];
  grouped: Map<string, Activity[]>;
  from: string;
  today: string;
  days: number;
  weekStartsOn: 0 | 1;
  booksCompleted: number;
  /** Just Track cards show records only, never a missed target. */
  justTrack?: boolean;
}) {
  const own = activities.filter((activity) => activity.disciplineId === discipline.id && activity.localDate >= from);
  const todayOwn = activities.filter((activity) => activity.disciplineId === discipline.id && activity.localDate === today);
  const consistency = consistencyForRange(discipline, grouped, from, today, weekStartsOn, today);
  const streak = streakFor(discipline, grouped, today, weekStartsOn);
  const todayProgress = progressForDate(discipline, grouped, today, weekStartsOn, today);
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
    const sleep = sleepStats(
      activities.filter((activity) => activity.disciplineId === "sleep"),
      activities.filter((activity) => activity.disciplineId === "wake")
    );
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
    <Card className="flex flex-col p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 basis-[9rem] items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}>
            <DisciplineIcon name={discipline.icon} size={14} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-[13px] font-medium leading-snug text-white/85">{discipline.name}</p>
            <p className="break-words text-[10px] leading-snug text-white/30">{justTrack ? "Just Track" : todayProgress.targetLabel}</p>
          </div>
        </div>
        {justTrack ? (
          <Pill tone="neutral">{own.length} {own.length === 1 ? "entry" : "entries"}</Pill>
        ) : (
          <Pill tone={consistency.pct >= 70 ? "success" : consistency.pct >= 40 ? "warning" : "neutral"}>{consistency.pct}%</Pill>
        )}
      </div>

      {justTrack ? (
        <p className="mt-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-[10.5px] leading-snug text-white/35">
          Recorded for your reference. No target and no missed days.
        </p>
      ) : (
        <div className="mt-3">
          <Progress value={consistency.pct} color={discipline.color} height={4} />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] leading-snug text-white/30">
            <span>{consistency.met} of {consistency.total} {quitting ? "finished days clean" : "targets met"}</span>
            <span className={cn("flex items-center gap-1", streak.count > 0 && "text-white/50")}>
              <Flame size={10} /> {streak.count} {streak.unit === "week" ? "wk" : "d"}
            </span>
          </div>
        </div>
      )}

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
          {justTrack
            ? `${todayOwn.length} ${todayOwn.length === 1 ? "entry" : "entries"} today`
            : quit
              ? quit.todayStatus === "logged"
                ? "Logged today"
                : "Today · In progress"
              : `${formatAmount(todayProgress.current, todayProgress.unit)} today`}
        </span>
        <Link to={disciplinePath(discipline.id)} className="inline-flex items-center gap-1 text-[10.5px] text-white/40 transition-colors hover:text-white">
          Open <ArrowUpRight size={11} />
        </Link>
      </div>
    </Card>
  );
}
