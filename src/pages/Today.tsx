import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, Flame, Plus } from "lucide-react";
import { db } from "../lib/db";
import { formatShortDate, fromDateKey, lastNDays, todayKey } from "../lib/date";
import { disciplinePath } from "../lib/nav";
import { generalStats, groupByDate, progressForDate } from "../lib/stats";
import { activityStreak } from "../lib/stats";
import type { Activity } from "../lib/types";
import { DisciplineCard } from "../components/tracker/DisciplineCard";
import { QuickLog } from "../components/tracker/QuickLog";
import { DayTimeline } from "../components/tracker/DayTimeline";
import { ActivityEditorSheet } from "../components/tracker/ActivityEditorSheet";
import { PageHeader } from "../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning.";
  if (hour < 17) return "Good afternoon.";
  return "Good evening.";
}

export function TodayPage() {
  const navigate = useNavigate();
  const today = todayKey();
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const [editing, setEditing] = useState<Activity | null>(null);

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const enabled = disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt);
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => new Map(disciplines.map((item) => [item.id, item])), [disciplines]);
  const booksById = useMemo(() => new Map(books.map((item) => [item.id, item])), [books]);
  const todayActivities = grouped.get(today) ?? [];
  const last7 = lastNDays(7);
  const general = generalStats(enabled, grouped, activities, last7[0]!, today, today, weekStartsOn);
  const dailyStreak = activityStreak(grouped, today);
  const activeToday = enabled.filter((discipline) => progressForDate(discipline, grouped, today, weekStartsOn).met).length;
  const empty = activities.length === 0;
  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={dateLabel}
        title={greetingForHour(new Date().getHours())}
        description="Don't chase perfect days. Build repeatable ones."
        action={
          <Link to="/calendar" className="hidden items-center gap-1 rounded-full border border-white/[0.08] px-3 py-1.5 text-[11px] text-white/50 transition-colors hover:text-white sm:inline-flex">
            Calendar <ArrowRight size={12} />
          </Link>
        }
      />

      <GlowCard color="#2ee6b6" className="p-5">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.16em] text-white/40">
              <Flame size={11} className="text-[#2ee6b6]" /> Current streak
            </p>
            <p className="mt-1.5 text-[32px] font-semibold leading-none tracking-[-0.03em] text-white">
              {dailyStreak} <span className="text-[15px] font-medium text-white/40">{dailyStreak === 1 ? "day" : "days"}</span>
            </p>
            <p className="mt-2 max-w-[15rem] text-[12px] leading-5 text-white/40">
              {dailyStreak > 0 ? "One ordinary action kept today's chain alive." : "Log one small action to start the chain."}
            </p>
          </div>

          <div className="min-w-[190px] flex-1">
            <div className="flex items-end justify-between gap-1.5">
              {last7.map((key) => {
                const count = (grouped.get(key) ?? []).length;
                const isToday = key === today;
                return (
                  <div key={key} className="flex flex-1 flex-col items-center gap-1.5">
                    <div
                      className={cn(
                        "w-full rounded-full transition-colors",
                        count > 0 ? "bg-[#2ee6b6]" : "bg-white/[0.08]",
                        isToday && "ring-2 ring-[#2ee6b6]/25 ring-offset-2 ring-offset-[#1b1b1e]"
                      )}
                      style={{ height: `${Math.min(34, 10 + count * 5)}px`, opacity: count > 0 ? 1 : 0.7 }}
                      title={`${formatShortDate(key)} · ${count} ${count === 1 ? "entry" : "entries"}`}
                    />
                    <span className={cn("text-[9px]", isToday ? "text-white/70" : "text-white/30")}>
                      {formatShortDate(key).slice(0, 3)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-5 grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-4">
          <div>
            <p className="text-[10px] text-white/35">Targets met today</p>
            <p className="mt-0.5 text-[16px] font-semibold text-white">{activeToday}<span className="text-[11px] font-normal text-white/35"> / {enabled.length}</span></p>
          </div>
          <div>
            <p className="text-[10px] text-white/35">7-day consistency</p>
            <p className="mt-0.5 text-[16px] font-semibold text-white">{general.consistencyPct}%</p>
          </div>
          <div>
            <p className="text-[10px] text-white/35">Active days</p>
            <p className="mt-0.5 text-[16px] font-semibold text-white">{general.activeDays}<span className="text-[11px] font-normal text-white/35"> / 7</span></p>
          </div>
        </div>
      </GlowCard>

      {empty ? (
        <Card className="flex flex-col items-start gap-3 border-[#2ee6b6]/15 bg-[#2ee6b6]/[0.04] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[14px] font-medium text-white">Start with one small action.</p>
            <p className="mt-1 text-[12.5px] leading-5 text-white/45">Log a glass of water or your last meal — the rest can wait.</p>
          </div>
          <Button size="sm" onClick={() => navigate("/water")}>
            <Plus size={14} /> Add water
          </Button>
        </Card>
      ) : null}

      <section>
        <SectionHeader title="Today's disciplines" description="Progress from the activities you actually logged." className="mb-3" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {enabled.map((discipline) => (
            <DisciplineCard
              key={discipline.id}
              discipline={discipline}
              progress={progressForDate(discipline, grouped, today, weekStartsOn)}
              dateLabel={formatShortDate(today)}
              onOpen={() => navigate(disciplinePath(discipline.id))}
              compact
            />
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <QuickLog disciplines={enabled} />
        <Card className="p-4 sm:p-5">
          <SectionHeader
            title="Today's timeline"
            description={todayActivities.length ? `${todayActivities.length} ${todayActivities.length === 1 ? "entry" : "entries"} in order.` : "Your day will appear here."}
            action={
              <Link to="/calendar" className="inline-flex items-center gap-1 text-[11px] text-white/35 hover:text-white">
                Full view <ArrowRight size={11} />
              </Link>
            }
          />
          <div className="mt-3 max-h-[22rem] overflow-y-auto pr-1">
            <DayTimeline
              activities={todayActivities}
              disciplinesById={disciplinesById}
              booksById={booksById}
              onSelect={setEditing}
              emptyLabel="No activity yet today. Use Quick log to start."
            />
          </div>
        </Card>
      </div>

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
