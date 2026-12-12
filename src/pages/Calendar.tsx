import { useMemo, useState } from "react";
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
  monthGrid,
  relativeDayLabel,
  toDateKey,
  todayKey,
  weekKeys,
  weekRangeLabel
} from "../lib/date";
import { groupByDate, progressForDate } from "../lib/stats";
import { activityTitle } from "../lib/display";
import type { Activity } from "../lib/types";
import { ActivityEditorSheet } from "../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../components/tracker/DayTimeline";
import { PageHeader, Pill, SegmentedControl, StatTile } from "../components/ui/misc";
import { Card, SectionHeader } from "../components/ui/card";
import { IconButton } from "../components/ui/button";
import { DisciplineIcon } from "../components/ui/discipline-icon";
import { cn } from "../lib/utils";

type View = "day" | "week" | "month";

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function CalendarPage() {
  const today = todayKey();
  const [anchor, setAnchor] = useState(today);
  const [view, setView] = useState<View>("month");
  const [editing, setEditing] = useState<Activity | null>(null);
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);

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
  const metOnDay = enabled.filter((discipline) => progressForDate(discipline, grouped, anchor, weekStartsOn).met).length;
  const weekdayLabels = Array.from({ length: 7 }, (_, index) => WEEKDAY_NAMES[(index + weekStartsOn) % 7]);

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
          <div className="flex items-center gap-1">
            <IconButton label="Previous period" onClick={() => shift(-1)}>
              <ChevronLeft size={17} />
            </IconButton>
            <IconButton label="Next period" onClick={() => shift(1)}>
              <ChevronRight size={17} />
            </IconButton>
            <div className="ml-1 min-w-0">
              <p className="truncate text-[13.5px] font-medium text-white/85">{heading}</p>
              <button type="button" onClick={() => setAnchor(today)} className="text-[10.5px] text-white/30 hover:text-white/60">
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
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Activities" value={dayActivities.length} />
            <StatTile label="Disciplines" value={new Set(dayActivities.map((activity) => activity.disciplineId)).size} />
            <StatTile label="Targets met" value={`${metOnDay} / ${enabled.length}`} />
          </div>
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
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="This week" value={week.reduce((sum, key) => sum + (grouped.get(key) ?? []).length, 0)} note="entries" />
            <StatTile label="Active days" value={week.filter((key) => (grouped.get(key) ?? []).length > 0).length} note="of 7" />
            <StatTile label="Targets met today" value={`${metOnDay} / ${enabled.length}`} />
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
                    "flex min-h-[150px] flex-col rounded-2xl border p-3 text-left transition-colors",
                    isToday ? "border-[#7a2ff2]/30 bg-[#7a2ff2]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className={cn("text-[11px] font-medium", isToday ? "text-[#c4a2fb]" : "text-white/45")}>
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
                      <div key={item.id} className="flex items-center gap-1.5">
                        <DisciplineIcon name={disciplinesById.get(item.disciplineId)?.icon ?? "sparkles"} size={10} color={disciplinesById.get(item.disciplineId)?.color} />
                        <span className="truncate text-[9.5px] text-white/45">{formatTime(item.occurredAt)} {activityTitle(item, disciplinesById.get(item.disciplineId)?.name ?? "")}</span>
                      </div>
                    ))}
                    {items.length > 3 ? <p className="text-[9px] text-white/25">+{items.length - 3} more</p> : null}
                    {!items.length ? <p className="text-[9.5px] text-white/20">No entries</p> : null}
                  </div>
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
                      "relative flex aspect-square min-h-[44px] flex-col items-center justify-center rounded-xl border text-[11.5px] transition-colors",
                      day.inMonth ? "border-white/[0.05] bg-white/[0.02] text-white/70 hover:border-white/[0.14]" : "border-transparent text-white/15",
                      day.isToday && "border-[#7a2ff2]/40 bg-[#7a2ff2]/[0.08] text-[#cbb0ff]",
                      anchor === day.key && "ring-1 ring-[#7a2ff2]/60"
                    )}
                  >
                    <span className={cn(day.isToday && "font-semibold")}>{Number(day.key.slice(-2))}</span>
                    <span className="absolute bottom-1.5 flex items-center gap-0.5">
                      {unique.slice(0, 3).map((disciplineId) => (
                        <span key={disciplineId} className="h-1 w-1 rounded-full" style={{ backgroundColor: disciplinesById.get(disciplineId)?.color ?? "#7a2ff2" }} />
                      ))}
                      {unique.length > 3 ? <span className="text-[7px] text-white/35">+</span> : null}
                    </span>
                    {items.length > 4 ? (
                      <span className="absolute right-1 top-1 text-[7.5px] text-white/25">{items.length}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-center text-[10.5px] text-white/25">Tap a day to open its timeline.</p>
          </Card>
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="This month" value={monthEntries} note="entries" />
            <StatTile label="Active days" value={monthActiveDays} note={`of ${monthKeys.length}`} />
            <StatTile
              label="Selected day"
              value={formatDate(anchor)}
              valueClassName="text-[15px]"
              note={`${grouped.get(anchor)?.length ?? 0} entries`}
            />
          </div>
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
