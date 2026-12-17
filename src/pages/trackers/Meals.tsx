import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Utensils } from "lucide-react";
import { db } from "../../lib/db";
import { formatShortDate, formatTime, lastNDays, relativeDayLabel, todayKey } from "../../lib/date";
import { MEAL_LABELS, MEAL_OPTIONS } from "../../lib/display";
import { logMeal } from "../../lib/repo";
import { successFeedback, tapFeedback } from "../../lib/alerts";
import { useLogWhen } from "../../lib/useLogWhen";
import { useLogIntent } from "../../lib/logIntent";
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
import { useToast } from "../../components/ui/toast";
import { cn } from "../../lib/utils";

export function MealsPage() {
  const meals = useLiveQuery(() => db.disciplines.get("meals"), [], undefined);
  const activities = useLiveQuery(() => db.activities.where("disciplineId").equals("meals").toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const toast = useToast();
  const [editing, setEditing] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const when = useLogWhen();

  useLogIntent(Boolean(meals));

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
    tapFeedback();
    try {
      const activity = await logMeal(meals.id, meal, undefined, when.at());
      when.reset();
      successFeedback();
      toast(`${MEAL_LABELS[meal]} logged · ${formatTime(activity.occurredAt)}`);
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

      <GlowCard color={meals.color} className="p-4 sm:p-5">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1 basis-[12rem]">
            <p className="text-[11px] text-white/45">Logged today</p>
            <p className="mt-1 break-words text-[32px] font-semibold leading-tight tracking-[-0.03em] text-white">
              {todayEntries.length}<span className="whitespace-nowrap text-[14px] font-normal text-white/35"> of {target.amount} meals</span>
            </p>
            <p className="mt-1.5 text-[11.5px] text-white/40">{formatShortDate(today)}</p>
          </div>
          <Pill tone={progress.met ? "success" : "neutral"}>
            {progress.met ? <><Check size={10} /> Enough meals</> : "Keep going"}
          </Pill>
        </div>

        <Progress value={progress.pct} color={meals.color} className="relative z-10 mt-4" height={6} />

        <div className="stat-grid-4 relative z-10 mt-4">
          {timesByMeal.map((meal) => (
            <div key={meal.value} className="min-w-0 rounded-xl border border-white/[0.06] bg-black/10 px-2.5 py-2">
              <p className="text-[10px] leading-snug text-white/35">{meal.label}</p>
              <p className={cn("mt-0.5 break-words text-[11.5px] leading-snug", meal.entries.length ? "font-medium text-white/80" : "text-white/25")}>
                {meal.entries.length ? meal.entries.map((entry) => formatTime(entry.occurredAt)).join(", ") : "Not yet"}
              </p>
            </div>
          ))}
        </div>
      </GlowCard>

      <Card className="p-4 sm:p-5" data-log-form>
        <SectionHeader title="Log a meal" description="Remembered breakfast at 9? Set the time first, then tap the meal." action={<Utensils size={16} className="text-[#f2b544]/70" />} />
        <div className="mt-4">
          <WhenField value={when.value} onChange={when.setValue} label="Ate at" hint="Backdate a meal you forgot to log — the calendar and stats use this time." />
        </div>
        <div className="fluid-grid mt-3">
          {MEAL_OPTIONS.map((meal) => (
            <button
              key={meal.value}
              type="button"
              disabled={busy}
              onClick={() => void logNow(meal.value)}
              className="min-w-0 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-4 text-left transition-all hover:border-[#f2b544]/30 hover:bg-[#f2b544]/[0.06] active:scale-[0.98]"
            >
              <span className="block break-words text-[14px] font-medium leading-snug text-white/85">{meal.label}</span>
              <span className="mt-1 block break-words text-[10px] leading-snug text-white/30">Log at {formatTime(when.at())}</span>
            </button>
          ))}
        </div>
        <ErrorText>{error}</ErrorText>
      </Card>

      <div className="stat-grid">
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
                <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
                  <p className="text-[10.5px] font-medium leading-snug text-white/40">{relativeDayLabel(key)}</p>
                  <p className="text-[10px] leading-snug text-white/25">{(grouped.get(key) ?? []).length} meals</p>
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
