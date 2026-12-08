import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Droplets, Play, Utensils } from "lucide-react";
import { db } from "../../lib/db";
import { MEAL_OPTIONS } from "../../lib/display";
import { addWater, logMeal } from "../../lib/repo";
import { formatTime, nowIso } from "../../lib/date";
import type { Discipline, MealType } from "../../lib/types";
import { Card, SectionHeader } from "../ui/card";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

export function QuickLog({ disciplines }: { disciplines: Discipline[] }) {
  const navigate = useNavigate();
  const presets = useLiveQuery(() => db.waterPresets.orderBy("sortOrder").toArray(), [], []);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const water = disciplines.find((discipline) => discipline.id === "water" && discipline.enabled);
  const meals = disciplines.find((discipline) => discipline.id === "meals" && discipline.enabled);
  const meditation = disciplines.find((discipline) => discipline.id === "meditation" && discipline.enabled);

  const announce = (message: string) => {
    setFlash(message);
    window.setTimeout(() => setFlash((current) => (current === message ? null : current)), 3500);
  };

  const logWater = async (amount: number, label: string) => {
    if (!water || busy) return;
    setBusy(true);
    try {
      await addWater(water.id, amount, label);
      announce(`${amount} ml logged at ${formatTime(nowIso())}`);
    } catch (error) {
      announce(error instanceof Error ? error.message : "Could not add water.");
    } finally {
      setBusy(false);
    }
  };

  const logMealNow = async (meal: MealType) => {
    if (!meals || busy) return;
    setBusy(true);
    try {
      const activity = await logMeal(meals.id, meal);
      announce(`${meal[0]!.toUpperCase()}${meal.slice(1)} logged for ${formatTime(activity.occurredAt)}`);
    } catch (error) {
      announce(error instanceof Error ? error.message : "Could not log that meal.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Quick log"
        description="One action, timestamped now."
        action={<span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] text-white/40">Right now</span>}
      />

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
                onClick={() => void logMealNow(meal.value)}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-2 py-2.5 text-[11.5px] font-medium text-white/70 transition-colors hover:border-[#f2b544]/30 hover:bg-[#f2b544]/[0.07] hover:text-white active:scale-[0.98]"
              >
                {meal.label}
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
        <Button variant="ghost" size="sm" onClick={() => navigate("/calendar")}>
          Open timeline
        </Button>
      </div>

      <div aria-live="polite" className={cn("mt-3 flex min-h-5 items-center gap-1.5 text-[11px]", flash ? "text-[#6df3d2]" : "text-transparent")}>
        {flash ? <Check size={12} /> : null}
        {flash ?? "."}
      </div>
    </Card>
  );
}
