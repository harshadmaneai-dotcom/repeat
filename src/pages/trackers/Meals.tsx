import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Utensils } from "lucide-react";
import { db } from "../../lib/db";
import { formatShortDate, formatTime, lastNDays, nowDateTimeValue, parseDateTimeInput, relativeDayLabel, todayKey } from "../../lib/date";
import { MEAL_LABELS, MEAL_OPTIONS } from "../../lib/display";
import { logMeal } from "../../lib/repo";
import { formatMinutes } from "../../lib/date";
import { formatAmount, groupByDate, mealStats, progressForDate, targetForDate } from "../../lib/stats";
import type { Activity, MealType } from "../../lib/types";
import { ActivityEditorSheet } from "../../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../../components/tracker/DayTimeline";
import { WhenField } from "../../components/tracker/WhenField";
import { PageHeader, Pill, StatTile } from "../../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { ErrorText } from "../../components/ui/field";
import { Progress } from "../../components/ui/progress";
import { cn } from "../../lib/utils";

export function MealsPage() {
  const meals = useLiveQuery(() => db.disciplines.get("meals"), [], undefined);
  const activities = useLiveQuery(() => db.activities.where("disciplineId").equals("meals").toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState(nowDateTimeValue());

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const today = todayKey();
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => (meals ? new Map([[meals.id, meals]]) : new Map()), [meals]);
  const booksById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const todayEntries = grouped.get(today) ?? [];
  const progress = meals ? progressForDate(meals, grouped, today, weekStartsOn) : null;
  const target = meals ? targetForDate(meals, today) : null;
  const recentKeys = lastNDays(30);
  const stats = mealStats(activities.filter((activity) => activity.localDate >= recentKeys[0]!));
  const historyDays = [...grouped.keys()]
    .filter((key) => key < today && key >= recentKeys[0]!)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 7);

  const logNow = async (meal: MealType) => {
    if (!meals || busy) return;
    setBusy(true);
    setError(null);
    try {
      const activity = await logMeal(meals.id, meal, undefined, parseDateTimeInput(when));
      setFlash(`${MEAL_LABELS[meal]} logged · ${formatTime(activity.occurredAt)}`);
      setWhen(nowDateTimeValue());
      window.setTimeout(() => setFlash(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log that meal.");
    } finally {
      setBusy(false);
    }
  };

  if (!meals || !progress || !target) {
    return <Card>Meal tracking is unavailable.</Card>;
  }

  const timesByMeal = MEAL_OPTIONS.map((option) => {
    const entries = todayEntries.filter((entry) => entry.mealType === option.value);
    return { ...option, entries };
  });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Discipline"
        title="Meals"
        description="See the rhythm of your day. No calories, no guilt."
        action={<Pill>{formatAmount(target.amount, target.unit)} / day</Pill>}
      />

      <GlowCard color={meals.color} className="p-5">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-white/35">Logged today</p>
            <p className="mt-1 text-[32px] font-semibold leading-none tracking-[-0.03em] text-white">
              {todayEntries.length}<span className="text-[14px] font-normal text-white/35"> of {target.amount} meals</span>
            </p>
            <p className="mt-1.5 text-[11.5px] text-white/40">{formatShortDate(today)}</p>
          </div>
          <Pill tone={progress.met ? "success" : "neutral"}>
            {progress.met ? <><Check size={10} /> Enough meals</> : "Keep going"}
          </Pill>
        </div>

        <Progress value={progress.pct} color={meals.color} className="relative z-10 mt-4" height={6} />

        <div className="relative z-10 mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {timesByMeal.map((meal) => (
            <div key={meal.value} className="rounded-xl border border-white/[0.06] bg-black/10 px-2.5 py-2">
              <p className="text-[10px] text-white/35">{meal.label}</p>
              <p className={cn("mt-0.5 truncate text-[11.5px]", meal.entries.length ? "font-medium text-white/80" : "text-white/25")}>
                {meal.entries.length ? meal.entries.map((entry) => formatTime(entry.occurredAt)).join(", ") : "Not yet"}
              </p>
            </div>
          ))}
        </div>
      </GlowCard>

      <Card className="p-4 sm:p-5">
        <SectionHeader title="Log a meal" description="Remembered breakfast at 9? Set the time first, then tap the meal." action={<Utensils size={16} className="text-[#f2b544]/70" />} />
        <div className="mt-4">
          <WhenField value={when} onChange={setWhen} label="Ate at" hint="Backdate a meal you forgot to log — the calendar and stats use this time." />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MEAL_OPTIONS.map((meal) => (
            <button
              key={meal.value}
              type="button"
              disabled={busy}
              onClick={() => void logNow(meal.value)}
              className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-4 text-left transition-all hover:border-[#f2b544]/30 hover:bg-[#f2b544]/[0.06] active:scale-[0.98]"
            >
              <span className="text-[14px] font-medium text-white/85">{meal.label}</span>
              <span className="mt-1 block text-[10px] text-white/30">Log at {formatTime(parseDateTimeInput(when))}</span>
            </button>
          ))}
        </div>
        <div aria-live="polite" className={cn("mt-2 min-h-5 text-[11px]", flash ? "text-[#ffd27a]" : "text-transparent")}>
          {flash ?? "."}
        </div>
        <ErrorText>{error}</ErrorText>
      </Card>

      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Avg between meals" value={stats.avgIntervalMinutes ? formatMinutes(stats.avgIntervalMinutes) : "—"} />
        <StatTile label="First meal" value={stats.avgFirst} note="30-day average" />
        <StatTile label="Last meal" value={stats.avgLast} note="30-day average" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
        <Card className="p-4 sm:p-5">
          <SectionHeader title="Today" description="Gaps show the time between meals." />
          <div className="mt-3">
            <DayTimeline
              activities={todayEntries}
              disciplinesById={disciplinesById}
              booksById={booksById}
              onSelect={setEditing}
              emptyLabel="No meals logged yet today."
            />
          </div>
          {stats.avgPerActiveDay > 0 ? (
            <p className="mt-3 border-t border-white/[0.06] pt-3 text-[11px] text-white/30">
              Over the last 30 days you averaged {stats.avgPerActiveDay.toFixed(1)} meals on days you logged.
            </p>
          ) : null}
        </Card>

        <Card className="p-4 sm:p-5">
          <SectionHeader title="Recent history" description="Tap a meal to correct its time or note." />
          <div className="mt-3 max-h-[24rem] space-y-4 overflow-y-auto pr-1">
            {historyDays.length ? historyDays.map((key) => (
              <div key={key}>
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-white/30">{relativeDayLabel(key)}</p>
                  <p className="text-[10px] text-white/25">{(grouped.get(key) ?? []).length} meals</p>
                </div>
                <DayTimeline
                  activities={grouped.get(key) ?? []}
                  disciplinesById={disciplinesById}
                  booksById={booksById}
                  onSelect={setEditing}
                  showGaps={false}
                />
              </div>
            )) : (
              <p className="text-[12px] text-white/30">History will build as you log meals.</p>
            )}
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
