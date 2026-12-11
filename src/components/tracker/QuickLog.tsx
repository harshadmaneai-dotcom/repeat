import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Droplets, Play, Sunrise, Utensils } from "lucide-react";
import { db } from "../../lib/db";
import { MEAL_OPTIONS } from "../../lib/display";
import { addWater, createActivity, logMeal } from "../../lib/repo";
import {
  describeDateTimeInput,
  formatDate,
  formatTime,
  isTodayValue,
  nowDateTimeValue,
  parseDateTimeInput,
  todayKey,
  toDateKey
} from "../../lib/date";
import type { Discipline, MealType } from "../../lib/types";
import { Card, SectionHeader } from "../ui/card";
import { Button } from "../ui/button";
import { WhenField } from "./WhenField";
import { cn } from "../../lib/utils";

export function QuickLog({ disciplines }: { disciplines: Discipline[] }) {
  const navigate = useNavigate();
  const presets = useLiveQuery(() => db.waterPresets.orderBy("sortOrder").toArray(), [], []);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState(nowDateTimeValue());
  const water = disciplines.find((discipline) => discipline.id === "water" && discipline.enabled);
  const meals = disciplines.find((discipline) => discipline.id === "meals" && discipline.enabled);
  const meditation = disciplines.find((discipline) => discipline.id === "meditation" && discipline.enabled);
  const wake = disciplines.find((discipline) => discipline.id === "wake" && discipline.enabled);
  const sleep = disciplines.find((discipline) => discipline.id === "sleep" && discipline.enabled);

  const announce = (message: string) => {
    setFlash(message);
    window.setTimeout(() => setFlash((current) => (current === message ? null : current)), 3500);
  };

  const at = () => parseDateTimeInput(when);
  const backdated = !isTodayValue(when);

  /** Past entries say which day they belong to, so a backdated log is never a surprise. */
  const stampFor = (occurredAt: string, localDate: string) => {
    const day = localDate || toDateKey(occurredAt);
    return day === todayKey() ? formatTime(occurredAt) : `${formatDate(day)} · ${formatTime(occurredAt)}`;
  };

  const logWater = async (amount: number, label: string) => {
    if (!water || busy) return;
    setBusy(true);
    try {
      const activity = await addWater(water.id, amount, label, at());
      announce(`${amount} ml logged · ${stampFor(activity.occurredAt, activity.localDate)}`);
      setWhen(nowDateTimeValue());
    } catch (error) {
      announce(error instanceof Error ? error.message : "Could not add water.");
    } finally {
      setBusy(false);
    }
  };

  const logMealAt = async (meal: MealType) => {
    if (!meals || busy) return;
    setBusy(true);
    try {
      const activity = await logMeal(meals.id, meal, undefined, at());
      announce(`${meal[0]!.toUpperCase()}${meal.slice(1)} logged for ${stampFor(activity.occurredAt, activity.localDate)}`);
      setWhen(nowDateTimeValue());
    } catch (error) {
      announce(error instanceof Error ? error.message : "Could not log that meal.");
    } finally {
      setBusy(false);
    }
  };

  const logMoment = async (discipline: Discipline) => {
    if (busy) return;
    setBusy(true);
    try {
      const activity = await createActivity({
        disciplineId: discipline.id,
        occurredAt: at(),
        value: 1,
        unit: discipline.unit,
        source: "quick"
      });
      announce(`${discipline.name} · ${stampFor(activity.occurredAt, activity.localDate)}`);
      setWhen(nowDateTimeValue());
    } catch (error) {
      announce(error instanceof Error ? error.message : "Could not log that moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Quick log"
        description="Log it now, or pick the day and time it really happened."
        action={
          <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] text-white/45">
            {describeDateTimeInput(when)}
          </span>
        }
      />

      <div className="mt-3">
        <WhenField value={when} onChange={setWhen} label="Log for" />
      </div>

      {backdated ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#f2b544]/25 bg-[#f2b544]/[0.08] px-3 py-2">
          <p className="text-[11px] leading-4 text-[#ffd27a]">
            Filling in <span className="font-medium">{describeDateTimeInput(when)}</span>. The entry lands on that day, not today.
          </p>
          <button
            type="button"
            onClick={() => setWhen(nowDateTimeValue())}
            className="shrink-0 rounded-full bg-white/[0.08] px-2.5 py-1 text-[10.5px] font-medium text-white/70 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            Back to now
          </button>
        </div>
      ) : null}

      {water ? (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.14em] text-white/30">
            <Droplets size={11} /> Water
          </p>
          <div className="grid grid-cols-3 gap-2">
            {presets.slice(0, 3).map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={busy}
                onClick={() => void logWater(preset.amountMl, preset.label)}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-2 py-2.5 text-center transition-colors hover:border-[#2ee6b6]/30 hover:bg-[#2ee6b6]/[0.07] active:scale-[0.98]"
              >
                <span className="block text-[13px] font-semibold text-white/85">{preset.amountMl} ml</span>
                <span className="mt-0.5 block truncate text-[9.5px] text-white/35">{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {meals ? (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.14em] text-white/30">
            <Utensils size={11} /> Meals
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MEAL_OPTIONS.map((meal) => (
              <button
                key={meal.value}
                type="button"
                disabled={busy}
                onClick={() => void logMealAt(meal.value)}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-2 py-2.5 text-[11.5px] font-medium text-white/70 transition-colors hover:border-[#f2b544]/30 hover:bg-[#f2b544]/[0.07] hover:text-white active:scale-[0.98]"
              >
                {meal.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {wake || sleep ? (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.14em] text-white/30">
            <Sunrise size={11} /> Sleep rhythm
          </p>
          <div className="grid grid-cols-2 gap-2">
            {sleep ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void logMoment(sleep)}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-[#8b8cf7]/30 hover:bg-[#8b8cf7]/[0.07]"
              >
                <span className="block text-[12px] font-medium text-white/85">Went to bed</span>
                <span className="mt-0.5 block text-[9.5px] text-white/35">at {formatTime(at())}</span>
              </button>
            ) : null}
            {wake ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void logMoment(wake)}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-[#f2b544]/30 hover:bg-[#f2b544]/[0.07]"
              >
                <span className="block text-[12px] font-medium text-white/85">Woke up</span>
                <span className="mt-0.5 block text-[9.5px] text-white/35">at {formatTime(at())}</span>
              </button>
            ) : null}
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
        <Button variant="ghost" size="sm" onClick={() => navigate("/calendar")}>
          Open timeline
        </Button>
      </div>

      <div aria-live="polite" className={cn("mt-3 flex min-h-5 items-center gap-1.5 text-[11px]", flash ? "text-[#c4a2fb]" : "text-transparent")}>
        {flash ? <Check size={12} className="animate-pop" /> : null}
        {flash ?? "."}
      </div>
    </Card>
  );
}
