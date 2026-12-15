import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Ban, Check, Droplets, Loader2, Play, Sunrise, Utensils } from "lucide-react";
import { db } from "../../lib/db";
import { MEAL_OPTIONS } from "../../lib/display";
import { addWater, createActivity, logMeal } from "../../lib/repo";
import { isQuitDiscipline, quitActionLabel, quitHabitName } from "../../lib/stats";
import { describeDateTimeInput, formatDate, formatTime, todayKey, toDateKey } from "../../lib/date";
import { successFeedback, tapFeedback } from "../../lib/alerts";
import { useLogWhen } from "../../lib/useLogWhen";
import type { Discipline, MealType } from "../../lib/types";
import { Card, SectionHeader } from "../ui/card";
import { Button } from "../ui/button";
import { WhenField } from "./WhenField";
import { useToast } from "../ui/toast";
import { cn } from "../../lib/utils";

export function QuickLog({ disciplines }: { disciplines: Discipline[] }) {
  const navigate = useNavigate();
  const toast = useToast();
  const presets = useLiveQuery(() => db.waterPresets.orderBy("sortOrder").toArray(), [], []);
  const when = useLogWhen();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const water = disciplines.find((discipline) => discipline.id === "water" && discipline.enabled);
  const meals = disciplines.find((discipline) => discipline.id === "meals" && discipline.enabled);
  const meditation = disciplines.find((discipline) => discipline.id === "meditation" && discipline.enabled);
  const wake = disciplines.find((discipline) => discipline.id === "wake" && discipline.enabled);
  const sleep = disciplines.find((discipline) => discipline.id === "sleep" && discipline.enabled);
  const quitHabits = disciplines.filter((discipline) => isQuitDiscipline(discipline));
  const backdated = when.backdated;

  /** Past entries say which day they belong to, so a backdated log is never a surprise. */
  const stampFor = (occurredAt: string, localDate: string) => {
    const day = localDate || toDateKey(occurredAt);
    return day === todayKey() ? formatTime(occurredAt) : `${formatDate(day)} · ${formatTime(occurredAt)}`;
  };

  /** The tapped button shows a check for a moment, so the user sees which one was saved. */
  const flashDone = (id: string) => {
    setDone(id);
    successFeedback();
    window.setTimeout(() => setDone((current) => (current === id ? null : current)), 1400);
  };

  const logWater = async (amount: number, label: string, id: string) => {
    if (!water || busy) return;
    setBusy(id);
    try {
      const activity = await addWater(water.id, amount, label, when.at());
      toast(`${amount} ml logged · ${stampFor(activity.occurredAt, activity.localDate)}`);
      when.reset();
      flashDone(id);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not add water.", "error");
    } finally {
      setBusy(null);
    }
  };

  const logMealAt = async (meal: MealType) => {
    if (!meals || busy) return;
    setBusy(meal);
    try {
      const activity = await logMeal(meals.id, meal, undefined, when.at());
      toast(`${meal[0]!.toUpperCase()}${meal.slice(1)} logged for ${stampFor(activity.occurredAt, activity.localDate)}`);
      when.reset();
      flashDone(meal);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not log that meal.", "error");
    } finally {
      setBusy(null);
    }
  };

  const logMoment = async (discipline: Discipline) => {
    if (busy) return;
    setBusy(discipline.id);
    try {
      const activity = await createActivity({
        disciplineId: discipline.id,
        occurredAt: when.at(),
        value: 1,
        unit: discipline.unit,
        source: "quick"
      });
      toast(`${discipline.name} · ${stampFor(activity.occurredAt, activity.localDate)}`);
      when.reset();
      flashDone(discipline.id);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not log that moment.", "error");
    } finally {
      setBusy(null);
    }
  };

  const logQuit = async (discipline: Discipline) => {
    if (busy) return;
    setBusy(discipline.id);
    try {
      const activity = await createActivity({
        disciplineId: discipline.id,
        occurredAt: when.at(),
        value: 1,
        unit: "log",
        source: "quick"
      });
      toast(`Logged · ${quitHabitName(discipline)} · ${stampFor(activity.occurredAt, activity.localDate)}`);
      when.reset();
      flashDone(discipline.id);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save that log.", "error");
    } finally {
      setBusy(null);
    }
  };

  const tileClass = (active: boolean) =>
    cn(
      "relative rounded-2xl border px-2 py-2.5 text-center transition-all active:scale-[0.97]",
      active
        ? "border-[#2ee6b6]/60 bg-[#2ee6b6]/12"
        : "border-white/[0.07] bg-white/[0.03] hover:border-[#2ee6b6]/30 hover:bg-[#2ee6b6]/[0.07]"
    );

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader title="Quick log" description="Log it now, or pick the day and time it really happened." />

      <div className="mt-3">
        <WhenField value={when.value} onChange={when.setValue} label="Log for" />
      </div>

      {backdated ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f2b544]/25 bg-[#f2b544]/[0.08] px-3 py-2">
          <p className="min-w-0 flex-1 basis-[10rem] text-[11px] leading-4 text-[#ffd27a]">
            Filling in <span className="font-medium">{describeDateTimeInput(when.value)}</span>. The entry lands on that day, not today.
          </p>
          <button
            type="button"
            onClick={when.reset}
            className="shrink-0 rounded-full bg-white/[0.08] px-2.5 py-1 text-[10.5px] font-medium text-white/70 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            Back to now
          </button>
        </div>
      ) : null}

      {water ? (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] text-white/40">
            <Droplets size={11} /> Water
          </p>
          <div className="fluid-grid">
            {presets.slice(0, 3).map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={Boolean(busy)}
                onPointerDown={tapFeedback}
                onClick={() => void logWater(preset.amountMl, preset.label, preset.id)}
                className={cn(tileClass(done === preset.id), "min-h-9")}
              >
                <span className="mb-1 flex h-3 items-center justify-center">
                  {busy === preset.id ? (
                    <Loader2 size={12} className="animate-spin text-white/50" />
                  ) : done === preset.id ? (
                    <Check size={12} className="animate-pop text-[#6df3d2]" />
                  ) : null}
                </span>
                <span className="block break-words text-[13px] font-semibold leading-snug text-white/85">{preset.amountMl} ml</span>
                <span className="mt-0.5 block break-words text-[9.5px] leading-snug text-white/35">{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {meals ? (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] text-white/40">
            <Utensils size={11} /> Meals
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 large-text:grid-cols-1">
            {MEAL_OPTIONS.map((meal) => (
              <button
                key={meal.value}
                type="button"
                disabled={Boolean(busy)}
                onPointerDown={tapFeedback}
                onClick={() => void logMealAt(meal.value)}
                className={cn(
                  "flex min-w-0 items-center justify-between gap-1.5 rounded-2xl border px-2 py-2.5 text-left text-[11.5px] font-medium leading-snug transition-all active:scale-[0.97]",
                  done === meal.value
                    ? "border-[#2ee6b6]/60 bg-[#2ee6b6]/12 text-white"
                    : "border-white/[0.07] bg-white/[0.03] text-white/70 hover:border-[#f2b544]/30 hover:bg-[#f2b544]/[0.07] hover:text-white"
                )}
              >
                <span className="min-w-0 break-words">{meal.label}</span>
                <span className="flex h-3 w-3 shrink-0 items-center justify-center">
                  {busy === meal.value ? (
                    <Loader2 size={11} className="animate-spin text-white/50" />
                  ) : done === meal.value ? (
                    <Check size={11} className="animate-pop text-[#6df3d2]" />
                  ) : null}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {wake || sleep ? (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] text-white/40">
            <Sunrise size={11} /> Sleep rhythm
          </p>
          <div className="fluid-grid">
            {sleep ? (
              <button
                type="button"
                disabled={Boolean(busy)}
                onPointerDown={tapFeedback}
                onClick={() => void logMoment(sleep)}
                className={cn(
                  "flex min-w-0 items-start justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.97]",
                  done === sleep.id
                    ? "border-[#2ee6b6]/60 bg-[#2ee6b6]/12"
                    : "border-white/[0.07] bg-white/[0.03] hover:border-[#8b8cf7]/30 hover:bg-[#8b8cf7]/[0.07]"
                )}
              >
                <span className="min-w-0">
                  <span className="block break-words text-[12px] font-medium leading-snug text-white/85">Went to bed</span>
                  <span className="mt-0.5 block break-words text-[9.5px] leading-snug text-white/35">at {formatTime(when.at())}</span>
                </span>
                <span className="flex h-3 w-3 shrink-0 items-center justify-center">
                  {done === sleep.id ? <Check size={11} className="animate-pop text-[#6df3d2]" /> : null}
                </span>
              </button>
            ) : null}
            {wake ? (
              <button
                type="button"
                disabled={Boolean(busy)}
                onPointerDown={tapFeedback}
                onClick={() => void logMoment(wake)}
                className={cn(
                  "flex min-w-0 items-start justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.97]",
                  done === wake.id
                    ? "border-[#2ee6b6]/60 bg-[#2ee6b6]/12"
                    : "border-white/[0.07] bg-white/[0.03] hover:border-[#f2b544]/30 hover:bg-[#f2b544]/[0.07]"
                )}
              >
                <span className="min-w-0">
                  <span className="block break-words text-[12px] font-medium leading-snug text-white/85">Woke up</span>
                  <span className="mt-0.5 block break-words text-[9.5px] leading-snug text-white/35">at {formatTime(when.at())}</span>
                </span>
                <span className="flex h-3 w-3 shrink-0 items-center justify-center">
                  {done === wake.id ? <Check size={11} className="animate-pop text-[#6df3d2]" /> : null}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {quitHabits.length ? (
        <div className="mt-4">
          <p className="mb-1 flex items-center gap-1.5 text-[11px] text-white/40">
            <Ban size={11} /> Quit habits
          </p>
          <p className="mb-2 text-[10.5px] leading-snug text-white/30">
            Only log when it happens. A finished day with no log counts as clean automatically.
          </p>
          <div className="fluid-grid">
            {quitHabits.map((discipline) => (
              <button
                key={discipline.id}
                type="button"
                disabled={Boolean(busy)}
                onPointerDown={tapFeedback}
                onClick={() => void logQuit(discipline)}
                className={cn(
                  "flex min-w-0 items-start justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.97]",
                  done === discipline.id
                    ? "border-[#2ee6b6]/60 bg-[#2ee6b6]/12"
                    : "border-white/[0.07] bg-white/[0.03] hover:border-[#f26f4a]/30 hover:bg-[#f26f4a]/[0.07]"
                )}
              >
                <span className="min-w-0">
                  <span className="block break-words text-[12px] font-medium leading-snug text-white/85">{quitActionLabel(discipline)}</span>
                  <span className="mt-0.5 block break-words text-[9.5px] leading-snug text-white/35">Only if you actually do it</span>
                </span>
                <span className="flex h-3 w-3 shrink-0 items-center justify-center">
                  {busy === discipline.id ? (
                    <Loader2 size={11} className="animate-spin text-white/50" />
                  ) : done === discipline.id ? (
                    <Check size={11} className="animate-pop text-[#6df3d2]" />
                  ) : null}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {meditation ? (
          <Button variant="secondary" size="sm" onClick={() => navigate("/meditation")}>
            <Play size={13} /> Meditation
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={() => navigate("/reading")}>
          Log reading
        </Button>
        <Button variant="ghost" size="sm" onClick={() => navigate("/sleep")}>
          Sleep detail
        </Button>
        <Button variant="ghost" size="sm" onClick={() => navigate("/calendar?view=day")}>
          Open timeline
        </Button>
      </div>
    </Card>
  );
}
