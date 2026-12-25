import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { addDays } from "date-fns";
import { Check, ChevronLeft, ChevronRight, Droplets, Pencil, Plus, Trash2 } from "lucide-react";
import { db } from "../../lib/db";
import { formatDayHeading, fromDateKey, lastNDays, relativeDayLabel, toDateKey, todayKey } from "../../lib/date";
import { addWater, deleteWaterPreset, saveWaterPreset } from "../../lib/repo";
import { successFeedback, tapFeedback } from "../../lib/alerts";
import { useLogWhen } from "../../lib/useLogWhen";
import { useLogIntent } from "../../lib/logIntent";
import { formatAmount, groupByDate, progressForDate, waterStats } from "../../lib/stats";
import { formatTime, formatTimeShort } from "../../lib/date";
import type { Activity, WaterPreset } from "../../lib/types";
import { ActivityEditorSheet } from "../../components/tracker/ActivityEditorSheet";
import { DayTimeline } from "../../components/tracker/DayTimeline";
import { WhenField } from "../../components/tracker/WhenField";
import { PageHeader, Pill, StatTile } from "../../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../../components/ui/card";
import { Button, IconButton } from "../../components/ui/button";
import { ErrorText, Field, Input } from "../../components/ui/field";
import { Progress } from "../../components/ui/progress";
import { Sheet } from "../../components/ui/sheet";
import { useToast } from "../../components/ui/toast";

export function WaterPage() {
  const water = useLiveQuery(() => db.disciplines.get("water"), [], undefined);
  const activities = useLiveQuery(() => db.activities.where("disciplineId").equals("water").toArray(), [], []);
  const presets = useLiveQuery(() => db.waterPresets.orderBy("sortOrder").toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const [selected, setSelected] = useState(todayKey());
  const toast = useToast();
  const [custom, setCustom] = useState("");
  const when = useLogWhen();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [presetForm, setPresetForm] = useState<{ id?: string; label: string; amount: string }>({ label: "", amount: "" });

  useLogIntent(Boolean(water));

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => (water ? new Map([[water.id, water]]) : new Map()), [water]);
  const booksById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const progress = water ? progressForDate(water, grouped, selected, weekStartsOn) : null;
  const dayEntries = grouped.get(selected) ?? [];
  const recent = lastNDays(30, selected);
  const stats = waterStats(activities.filter((activity) => activity.localDate >= recent[0]!), 30);

  const quickAdd = async (amount: number, label: string) => {
    if (!water) return;
    tapFeedback();
    try {
      const activity = await addWater(water.id, amount, label, when.at());
      when.reset();
      setError(null);
      successFeedback();
      toast(`${amount} ml added · ${formatTime(activity.occurredAt)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add water.");
    }
  };

  /** Browsing to another day also moves the log time there, so adding a glass fills that day. */
  const goToDay = (key: string) => {
    setSelected(key);
    when.setValue(`${key}T${formatTimeShort(new Date())}`);
  };

  const addCustom = async () => {
    const amount = Number(custom);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount in millilitres.");
      return;
    }
    await quickAdd(amount, "Custom");
    setCustom("");
  };

  const savePreset = async () => {
    try {
      await saveWaterPreset({ id: presetForm.id, label: presetForm.label, amountMl: Number(presetForm.amount) });
      setPresetForm({ label: "", amount: "" });
      toast("Cup saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that cup.");
    }
  };

  const removePreset = async (preset: WaterPreset) => {
    try {
      await deleteWaterPreset(preset.id);
      toast(`${preset.label} removed`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that cup.");
    }
  };

  if (!water || !progress) {
    return <Card>Water tracking is unavailable.</Card>;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Discipline"
        title="Water"
        description={`${water.description} Target ${formatAmount(progress.target, "ml")} a day.`}
        action={
          <Button variant="secondary" size="sm" onClick={() => setPresetsOpen(true)}>
            <Pencil size={13} /> Cup sizes
          </Button>
        }
      />

      <GlowCard color={water.color} className="p-4 sm:p-5">
        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <IconButton label="Previous day" onClick={() => goToDay(toDateKey(addDays(fromDateKey(selected), -1)))}>
                <ChevronLeft size={16} />
              </IconButton>
              <div className="min-w-0 flex-1 text-center">
                <p className="break-words text-[12.5px] font-medium leading-snug text-white/80">{relativeDayLabel(selected)}</p>
                <p className="break-words text-[10px] leading-snug text-white/30">{formatDayHeading(selected)}</p>
              </div>
              <IconButton
                label="Next day"
                disabled={selected === todayKey()}
                onClick={() => goToDay(toDateKey(addDays(fromDateKey(selected), 1)))}
                className="disabled:opacity-20"
              >
                <ChevronRight size={16} />
              </IconButton>
            </div>
            {selected !== todayKey() ? (
              <Button variant="ghost" size="sm" onClick={() => goToDay(todayKey())}>
                Today
              </Button>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1 basis-[10rem]">
              <p className="text-[11px] text-white/45">
                {selected === todayKey() ? "Water today" : "Water that day"}
              </p>
              <p className="mt-1 break-words text-[34px] font-semibold leading-tight tracking-[-0.03em] text-white">
                {formatAmount(progress.current, "ml")}
              </p>
              <p className="mt-1.5 text-[11.5px] text-white/40">of {formatAmount(progress.target, "ml")}</p>
            </div>
            <Pill tone={progress.met ? "success" : "neutral"}>
              {progress.met ? <><Check size={10} /> Target met</> : `${Math.round((progress.current / progress.target) * 100)}%`}
            </Pill>
          </div>

          <Progress value={progress.pct} color={water.color} className="mt-4" height={6} />
          <p className="mt-2 text-[10.5px] text-white/30">
            {progress.met ? "A repeatable day, banked." : `${formatAmount(Math.max(0, progress.target - progress.current), "ml")} to go`}
          </p>
        </div>
      </GlowCard>

      <div className="stat-grid">
        <StatTile label="30-day avg" value={formatAmount(stats.avgDailyMl, "ml")} note="per day" />
        <StatTile label="Best day" value={formatAmount(stats.bestDayMl, "ml")} />
        <StatTile label="30-day total" value={formatAmount(stats.totalMl, "ml")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <Card className="p-4 sm:p-5" data-log-form>
          <SectionHeader
            title="Add water"
            description="Tap a cup to log it — or set the time you actually drank it."
            action={<Pill>{presets.length} cups</Pill>}
          />
          {!presets.length ? (
            <div className="mt-3 rounded-2xl border border-dashed border-white/[0.09] px-4 py-4 text-center">
              <p className="text-[12px] leading-5 text-white/40">No cup sizes yet. Add your usual cups to log water in one tap.</p>
              <Button variant="secondary" size="sm" className="mt-2" onClick={() => setPresetsOpen(true)}>
                <Plus size={13} /> Add cup sizes
              </Button>
            </div>
          ) : null}
          <div className="mt-3 fluid-grid">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => void quickAdd(preset.amountMl, preset.label)}
                className="pressable group flex flex-col items-center gap-1 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-2 py-3.5 transition-all hover:border-[#2ee6b6]/30 hover:bg-[#2ee6b6]/[0.06]"
              >
                <Droplets size={16} className="text-[#2ee6b6]/70" />
                <span className="text-[14px] font-semibold text-white/90">{preset.amountMl} ml</span>
                <span className="max-w-full break-words text-center text-[9.5px] leading-snug text-white/35">{preset.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-3">
            <WhenField
              value={when.value}
              onChange={when.setValue}
              label="Drank at"
              hint={
                selected === todayKey()
                  ? undefined
                  : `Adding to ${relativeDayLabel(selected)}. Pick the time you drank it.`
              }
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Input
              className="min-w-0 flex-1 basis-[10rem]"
              type="number"
              min="1"
              inputMode="numeric"
              placeholder="Custom amount (ml)"
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void addCustom();
              }}
            />
            <Button onClick={() => void addCustom()} className="shrink-0">
              <Plus size={15} /> Add
            </Button>
          </div>

          <ErrorText>{error}</ErrorText>
        </Card>

        <Card className="p-4 sm:p-5">
          <SectionHeader
            title={selected === todayKey() ? "Today's entries" : `Entries · ${relativeDayLabel(selected)}`}
            description={dayEntries.length ? "Tap an entry to edit its amount or time." : "Individual glasses appear here."}
          />
          <div className="mt-3">
            <DayTimeline
              activities={dayEntries}
              disciplinesById={disciplinesById}
              booksById={booksById}
              onSelect={setEditing}
              showGaps={false}
              emptyLabel="No water logged for this day."
            />
          </div>
        </Card>
      </div>

      <Sheet
        open={presetsOpen}
        onClose={() => setPresetsOpen(false)}
        title="Cup sizes"
        description="These are shortcuts only. Every glass is saved as its own record."
      >
        <div className="space-y-2">
          {presets.map((preset) => (
            <div key={preset.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5">
              <div className="min-w-0 flex-1 basis-[9rem]">
                <p className="break-words text-[13px] font-medium leading-snug text-white/85">{preset.label}</p>
                <p className="text-[11px] leading-snug text-white/35">{preset.amountMl} ml</p>
              </div>
              <div className="flex shrink-0">
                <IconButton label={`Edit ${preset.label}`} onClick={() => setPresetForm({ id: preset.id, label: preset.label, amount: String(preset.amountMl) })}>
                  <Pencil size={14} />
                </IconButton>
                <IconButton label={`Delete ${preset.label}`} tone="danger" onClick={() => void removePreset(preset)}>
                  <Trash2 size={14} />
                </IconButton>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
          <p className="text-[12.5px] font-medium text-white/70">{presetForm.id ? "Edit cup" : "New cup"}</p>
          <div className="fluid-grid">
            <Field label="Name">
              <Input value={presetForm.label} placeholder="Small glass" onChange={(event) => setPresetForm({ ...presetForm, label: event.target.value })} />
            </Field>
            <Field label="Amount (ml)">
              <Input type="number" min="1" inputMode="numeric" value={presetForm.amount} placeholder="150" onChange={(event) => setPresetForm({ ...presetForm, amount: event.target.value })} />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            {presetForm.id ? (
              <Button variant="ghost" size="sm" onClick={() => setPresetForm({ label: "", amount: "" })}>
                Cancel edit
              </Button>
            ) : null}
            <Button size="sm" onClick={() => void savePreset()}>
              {presetForm.id ? "Save cup" : "Add cup"}
            </Button>
          </div>
        </div>
      </Sheet>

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
