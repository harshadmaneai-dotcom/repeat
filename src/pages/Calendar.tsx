import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { addDays, addMonths, format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db } from "../lib/db";
import {
  formatDate,
  formatDayMonth,
  weekdayShort,
  formatDayHeading,
  formatMonthHeading,
  formatShortDate,
  formatTime,
  fromDateKey,
  isoForDateTimeInput,
  monthGrid,
  relativeDayLabel,
  toDateKey,
  todayKey,
  weekKeys,
  weekRangeLabel
} from "../lib/date";
import { groupByDate, isQuitDiscipline, progressForDate, quitActionLabel, quitDayStatus, quitHabitName, quitRunLabel, quitStats } from "../lib/stats";
import { dailyTargetDisciplines, normalizeQuickLog } from "../lib/quickLog";
import { activityTitle } from "../lib/display";
import { createActivity } from "../lib/repo";
import type { Activity, Discipline } from "../lib/types";
import { ActivityEditorSheet } from "../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../components/tracker/DayTimeline";
import { PageHeader, Pill, SegmentedControl, StatTile } from "../components/ui/misc";
import { Card, SectionHeader } from "../components/ui/card";
import { Button, IconButton } from "../components/ui/button";
import { DisciplineIcon } from "../components/ui/discipline-icon";
import { cn } from "../lib/utils";

type View = "day" | "week" | "month";

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function CalendarPage() {
  const today = todayKey();
  const [anchor, setAnchor] = useState(today);
  // Only the quick log timeline link asks for a starting view. Every other entry starts on the month.
  const [searchParams] = useSearchParams();
  const [view, setView] = useState<View>(searchParams.get("view") === "day" ? "day" : "month");
  const [editing, setEditing] = useState<Activity | null>(null);
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const quickLogSetting = useLiveQuery(() => db.settings.get("quickLog"), [], undefined);

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => new Map(disciplines.map((discipline) => [discipline.id, discipline])), [disciplines]);
  const booksById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const anchorDate = fromDateKey(anchor);
  const days = monthGrid(anchorDate, weekStartsOn);
  const week = weekKeys(anchor, weekStartsOn);
  const dayActivities = grouped.get(anchor) ?? [];
  const monthKeys = days.filter((day) => day.inMonth).map((day) => day.key);
  const monthEntries = monthKeys.reduce((sum, key) => sum + (grouped.get(key) ?? []).length, 0);
  const monthActiveDays = monthKeys.filter((key) => (grouped.get(key) ?? []).length > 0).length;
  const enabled = disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt);
  const dailyTargets = dailyTargetDisciplines(enabled, normalizeQuickLog(quickLogSetting?.value));
  const quitDiscs = enabled.filter(isQuitDiscipline);
  const metOnDay = dailyTargets.filter((discipline) => progressForDate(discipline, grouped, anchor, weekStartsOn).met).length;
  const quitStatusLabel = (status: ReturnType<typeof quitDayStatus>) =>
    status === "success" ? "Clean day" : status === "logged" ? "Logged" : status === "in_progress" ? "In progress" : status === "before" ? "Not started" : "—";
  const quitStatusTone = (status: ReturnType<typeof quitDayStatus>) =>
    status === "success" ? "success" : status === "logged" ? "warning" : "neutral";
  const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const weekdayLabels = Array.from({ length: 7 }, (_, index) => WEEKDAY_NAMES[(index + weekStartsOn) % 7]);

  const logQuitOnDay = async (discipline: Discipline) => {
    if (anchor > today) return;
    const time = anchor === today ? format(new Date(), "HH:mm") : "12:00";
    try {
      await createActivity({
        disciplineId: discipline.id,
        occurredAt: isoForDateTimeInput(anchor, time),
        value: 1,
        unit: "log",
        source: "manual"
      });
    } catch (error) {
      // The day sheet stays open, so the user can try again.
      console.error(error);
    }
  };

  const shift = (direction: number) => {
    if (view === "day") setAnchor(toDateKey(addDays(fromDateKey(anchor), direction)));
    else if (view === "week") setAnchor(toDateKey(addDays(fromDateKey(anchor), direction * 7)));
    else setAnchor(toDateKey(addMonths(fromDateKey(anchor), direction)));
  };

  const selectDay = (key: string) => {
    setAnchor(key);
    setView("day");
  };

  const namedDay = relativeDayLabel(anchor);
  const heading =
    view === "day"
      ? namedDay === "Today" || namedDay === "Yesterday"
        ? `${namedDay} · ${formatDate(anchor)}`
        : formatDayHeading(anchor)
      : view === "week"
        ? weekRangeLabel(anchor, weekStartsOn)
        : formatMonthHeading(anchorDate);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Every activity, one place"
        title="Calendar"
        description="Daily, weekly and monthly history across every discipline."
        action={<Pill>{grouped.get(today)?.length ?? 0} entries today</Pill>}
      />

      <Card className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 basis-[12rem] items-center gap-1">
            <IconButton label="Previous period" onClick={() => shift(-1)}>
              <ChevronLeft size={17} />
            </IconButton>
            <IconButton label="Next period" onClick={() => shift(1)}>
              <ChevronRight size={17} />
            </IconButton>
            <div className="ml-1 min-w-0">
              <p className="break-words text-[13.5px] font-medium leading-snug text-white/85">{heading}</p>
              <button type="button" onClick={() => setAnchor(today)} className="pressable rounded-full px-1 py-0.5 text-[10.5px] text-white/30 hover:text-white/60">
                Back to today
              </button>
            </div>
          </div>
          <SegmentedControl
            label="Calendar view"
            value={view}
            onChange={setView}
            options={[
              { value: "day", label: "Day" },
              { value: "week", label: "Week" },
              { value: "month", label: "Month" }
            ]}
          />
        </div>
      </Card>

      {view === "day" ? (
        <>
          <div className="stat-grid">
            <StatTile label="Activities" value={dayActivities.length} />
            <StatTile label="Disciplines" value={new Set(dayActivities.map((activity) => activity.disciplineId)).size} />
            <StatTile label="Targets met" value={`${metOnDay} / ${dailyTargets.length}`} />
          </div>
          {quitDiscs.length ? (
            <Card className="p-4 sm:p-5">
              <SectionHeader title="Quit habits" description="A finished day with no log counts as clean automatically. Logs break the run." />
              <div className="mt-3 space-y-2">
                {quitDiscs.map((discipline) => {
                  const status = quitDayStatus(discipline, grouped, anchor, today);
                  const stats = quitStats(discipline, grouped, today);
                  const dayLog = dayActivities.find((item) => item.disciplineId === discipline.id);
                  return (
                    <div key={discipline.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                      <div className="flex min-w-0 flex-1 basis-[9rem] items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}>
                          <DisciplineIcon name={discipline.icon} size={13} />
                        </span>
                        <div className="min-w-0">
                          <p className="break-words text-[12px] font-medium leading-snug text-white/85">{discipline.name}</p>
                          <p className="break-words text-[10px] leading-snug text-white/35">{quitRunLabel(stats.streak, quitHabitName(discipline))}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Pill tone={quitStatusTone(status)}>{quitStatusLabel(status)}</Pill>
                        {dayLog ? (
                          <Button size="sm" variant="ghost" onClick={() => setEditing(dayLog)}>
                            Edit log
                          </Button>
                        ) : anchor <= today ? (
                          <Button size="sm" variant="secondary" onClick={() => void logQuitOnDay(discipline)}>
                            {quitActionLabel(discipline)}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : null}
          <Card className="p-4 sm:p-5">
            <SectionHeader
              title={formatDayHeading(anchor)}
              description={dayActivities.length ? "Chronological, with meaningful gaps between entries." : "Nothing recorded for this day."}
              action={<Pill>{dayActivities.length} entries</Pill>}
            />
            <div className="mt-4">
              <DayTimeline
                activities={dayActivities}
                disciplinesById={disciplinesById}
                booksById={booksById}
                onSelect={setEditing}
                emptyLabel="No activity on this day. Use the quick log or a discipline to add one."
              />
            </div>
          </Card>
        </>
      ) : null}

      {view === "week" ? (
        <>
          <div className="stat-grid">
            <StatTile label="This week" value={week.reduce((sum, key) => sum + (grouped.get(key) ?? []).length, 0)} note="entries" />
            <StatTile label="Active days" value={week.filter((key) => (grouped.get(key) ?? []).length > 0).length} note="of 7" />
            <StatTile label="Targets met today" value={`${metOnDay} / ${dailyTargets.length}`} />
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
            {week.map((key) => {
              const items = grouped.get(key) ?? [];
              const unique = [...new Set(items.map((item) => item.disciplineId))];
              const isToday = key === today;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectDay(key)}
                  className={cn(
                    "pressable flex min-h-[150px] flex-col rounded-2xl border p-3 text-left transition-colors",
                    isToday ? "border-[#7a2ff2]/30 bg-[#7a2ff2]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-1">
                    <span className={cn("min-w-0 break-words text-[11px] font-medium leading-snug", isToday ? "text-[#c4a2fb]" : "text-white/45")}>
                      {weekdayShort(key)} {formatDayMonth(key)}
                    </span>
                    <span className="text-[9.5px] text-white/25">{items.length || ""}</span>
                  </div>
                  <div className="mt-2 flex gap-1">
                    {unique.slice(0, 4).map((disciplineId) => {
                      const discipline = disciplinesById.get(disciplineId);
                      return <span key={disciplineId} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: discipline?.color ?? "#7a2ff2" }} />;
                    })}
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {items.slice(0, 3).map((item) => (
                      <div key={item.id} className="flex items-start gap-1.5">
                        <span className="mt-0.5 shrink-0"><DisciplineIcon name={disciplinesById.get(item.disciplineId)?.icon ?? "sparkles"} size={10} color={disciplinesById.get(item.disciplineId)?.color} /></span>
                        <span className="min-w-0 break-words text-[9.5px] leading-snug text-white/45">{formatTime(item.occurredAt)} {activityTitle(item, disciplinesById.get(item.disciplineId)?.name ?? "", undefined, Boolean(disciplinesById.get(item.disciplineId) && isQuitDiscipline(disciplinesById.get(item.disciplineId)!)))}</span>
                      </div>
                    ))}
                    {items.length > 3 ? <p className="text-[9px] text-white/25">+{items.length - 3} more</p> : null}
                    {!items.length ? <p className="text-[9.5px] text-white/20">No entries</p> : null}
                  </div>
                  {quitDiscs.length ? (
                    <div className="mt-2 space-y-0.5 border-t border-white/[0.05] pt-1.5">
                      {quitDiscs.map((discipline) => {
                        const status = quitDayStatus(discipline, grouped, key, today);
                        return (
                          <p key={discipline.id} className={cn("break-words text-[8.5px] leading-snug", status === "success" ? "text-[#6df3d2]/80" : status === "logged" ? "text-[#ffd27a]/80" : "text-white/30")}>
                            {cap(quitHabitName(discipline))} · {quitStatusLabel(status)}
                          </p>
                        );
                      })}
                    </div>
                  ) : null}
                  <span className="mt-auto pt-2 text-[9px] text-white/25">View day</span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}

      {view === "month" ? (
        <>
          <Card className="p-3 sm:p-4">
            <div className="mb-2 grid grid-cols-7 gap-1 sm:gap-1.5">
              {weekdayLabels.map((name) => (
                <div key={name} className="py-1 text-center text-[9.5px] font-medium uppercase tracking-[0.08em] text-white/25">
                  {name.slice(0, 2)}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {days.map((day) => {
                const items = grouped.get(day.key) ?? [];
                const unique = [...new Set(items.map((item) => item.disciplineId))];
                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => selectDay(day.key)}
                    aria-label={`${formatShortDate(day.key)}, ${items.length} activities`}
                    className={cn(
                      "relative flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-0.5 py-1.5 text-[11.5px] leading-none transition-colors",
                      day.inMonth ? "border-white/[0.05] bg-white/[0.02] text-white/70 hover:border-white/[0.14]" : "border-transparent text-white/15",
                      day.isToday && "border-[#7a2ff2]/40 bg-[#7a2ff2]/[0.08] text-[#cbb0ff]",
                      anchor === day.key && "ring-1 ring-[#7a2ff2]/60"
                    )}
                  >
                    <span className={cn("min-w-0 text-center", day.isToday && "font-semibold")}>{Number(day.key.slice(-2))}</span>
                    <span className="flex min-h-1 flex-wrap items-center justify-center gap-0.5">
                      {unique.slice(0, 3).map((disciplineId) => (
                        <span key={disciplineId} className="h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: disciplinesById.get(disciplineId)?.color ?? "#7a2ff2" }} />
                      ))}
                      {unique.length > 3 ? <span className="text-[7px] leading-none text-white/35">+</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-center text-[10.5px] text-white/25">Tap a day to open its timeline.</p>
          </Card>
          <div className="stat-grid">
            <StatTile label="This month" value={monthEntries} note="entries" />
            <StatTile label="Active days" value={monthActiveDays} note={`of ${monthKeys.length}`} />
            <StatTile
              label="Selected day"
              value={formatDate(anchor)}
              valueClassName="text-[15px]"
              note={`${grouped.get(anchor)?.length ?? 0} entries`}
            />
          </div>
          {quitDiscs.length ? (
            <Card className="p-4 sm:p-5">
              <SectionHeader title="Quit habits this month" description="Clean days count after they end. Today stays in progress unless logged." />
              <div className="mt-3 space-y-3">
                {quitDiscs.map((discipline) => {
                  const stats = quitStats(discipline, grouped, today);
                  const cleanInMonth = monthKeys.filter((key) => quitDayStatus(discipline, grouped, key, today) === "success").length;
                  const logsInMonth = monthKeys.filter((key) => quitDayStatus(discipline, grouped, key, today) === "logged").length;
                  return (
                    <div key={discipline.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="break-words text-[12px] font-medium leading-snug text-white/85">{discipline.name}</p>
                        <Pill tone={stats.todayStatus === "logged" ? "warning" : "neutral"}>
                          {stats.todayStatus === "logged" ? "Logged today" : "In progress"}
                        </Pill>
                      </div>
                      <p className="mt-1 break-words text-[10.5px] leading-snug text-white/40">
                        {quitRunLabel(stats.streak, quitHabitName(discipline))} · {cleanInMonth} clean {cleanInMonth === 1 ? "day" : "days"} this month · {logsInMonth} {logsInMonth === 1 ? "log" : "logs"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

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
