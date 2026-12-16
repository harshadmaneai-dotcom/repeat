import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { db } from "../lib/db";
import { createDiscipline, deleteDiscipline, setDisciplineEnabled, updateDiscipline } from "../lib/repo";
import { disciplineMode, isQuitDiscipline, quitStartKey, targetForDate, targetLabel } from "../lib/stats";
import { formatDate, todayKey } from "../lib/date";
import { withoutSleepCompanion } from "../lib/nav";
import type { Discipline, DisciplineMode, TargetPeriod, TrackingType } from "../lib/types";
import { PageHeader, Pill, SegmentedControl } from "../components/ui/misc";
import { Card, SectionHeader } from "../components/ui/card";
import { Button, IconButton } from "../components/ui/button";
import { ErrorText, Field, Input, Select, Textarea } from "../components/ui/field";
import { Sheet } from "../components/ui/sheet";
import { DISCIPLINE_ICON_NAMES, DisciplineIcon } from "../components/ui/discipline-icon";
import { cn } from "../lib/utils";

const TRACKING_LABELS: Record<TrackingType, string> = {
  numeric: "Numeric",
  event: "Event",
  duration: "Duration",
  timer: "Timer",
  custom: "Custom",
  moment: "Moment of the day"
};

const TRACKING_HINTS: Record<TrackingType, string> = {
  numeric: "Track a quantity, like glasses of water or pages read.",
  event: "Track something that happened, like a meal or a task.",
  duration: "Record how long something took, in minutes.",
  timer: "Start and stop a live session.",
  custom: "A flexible amount plus an optional note.",
  moment: "Record a time of day, like waking up or going to bed."
};

const COLORS = ["#7a2ff2", "#2ee6b6", "#f2b544", "#f26f4a", "#4d8df7", "#a78bfa", "#f472b6", "#34d399", "#fb923c"];

const EMPTY_FORM = {
  name: "",
  description: "",
  icon: "sparkles",
  color: "#7a2ff2",
  mode: "build" as DisciplineMode,
  tracking: "numeric" as TrackingType,
  unit: "units",
  amount: "1",
  period: "daily" as TargetPeriod,
  daysPerWeek: "",
  quitStart: "today" as "today" | "date",
  startedOn: "",
  pastClean: "yes" as "yes" | "no"
};

export function DisciplinesPage() {
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const activity of activities) map.set(activity.disciplineId, (map.get(activity.disciplineId) ?? 0) + 1);
    return map;
  }, [activities]);

  const editing = disciplines.find((discipline) => discipline.id === editingId) ?? null;

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, startedOn: todayKey() });
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (discipline: Discipline) => {
    const target = targetForDate(discipline, "9999-12-31");
    const quit = isQuitDiscipline(discipline);
    const startKey = quit ? quitStartKey(discipline) : todayKey();
    setEditingId(discipline.id);
    setForm({
      name: discipline.name,
      description: discipline.description,
      icon: discipline.icon,
      color: discipline.color,
      mode: disciplineMode(discipline),
      tracking: discipline.tracking,
      unit: discipline.unit,
      amount: String(target.amount),
      period: target.period,
      daysPerWeek: target.daysPerWeek != null ? String(target.daysPerWeek) : "",
      quitStart: quit && startKey < todayKey() ? "date" : "today",
      startedOn: startKey,
      pastClean: "yes"
    });
    setError(null);
    setFormOpen(true);
  };

  const save = async () => {
    setError(null);
    try {
      const quitting = form.mode === "quit";
      const today = todayKey();
      let startedOn: string | null = null;
      if (quitting) {
        if (form.quitStart === "today") {
          startedOn = today;
        } else {
          const picked = form.startedOn || today;
          if (picked > today) throw new Error("The start date cannot be in the future.");
          // Past days count as clean only when the user confirmed they were habit-free.
          startedOn = picked < today && form.pastClean === "no" ? today : picked;
        }
      }
      const payload = {
        name: form.name,
        description: form.description,
        icon: form.icon,
        color: form.color,
        mode: editing ? undefined : form.mode,
        tracking: quitting ? ("event" as TrackingType) : form.tracking,
        unit: quitting ? "log" : form.unit,
        amount: quitting ? 1 : Number(form.amount),
        period: quitting ? ("daily" as TargetPeriod) : form.period,
        daysPerWeek: quitting ? null : form.daysPerWeek ? Number(form.daysPerWeek) : null,
        startedOn
      };
      if (editing) await updateDiscipline(editing.id, payload);
      else await createDiscipline(payload);
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that discipline.");
    }
  };

  const toggle = async (discipline: Discipline) => {
    try {
      const next = !discipline.enabled;
      await setDisciplineEnabled(discipline.id, next);
      // Sleep and wake up are one section, so they turn on and off together.
      if (discipline.id === "sleep") await setDisciplineEnabled("wake", next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that discipline.");
    }
  };

  const remove = async (discipline: Discipline) => {
    if (discipline.kind === "builtin") return;
    if (confirmDeleteId !== discipline.id) {
      setConfirmDeleteId(discipline.id);
      return;
    }
    try {
      await deleteDiscipline(discipline.id);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete that discipline.");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Your systems"
        title="Disciplines"
        description="Everything you track lives here. Build a habit or quit one, and turn any of them on or off."
        action={
          <Button size="sm" onClick={openCreate}>
            <Plus size={14} /> New discipline
          </Button>
        }
      />

      <Card className="border-white/[0.06] bg-white/[0.02] p-4">
        <SectionHeader
          title="Start with what you have"
          description="Water, meals, meditation, reading, exercise and sleep are ready to use. Sleep holds both bedtime and wake up. You can rename them, change their target, or add your own habit."
        />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Object.entries(TRACKING_LABELS).map(([value, label]) => (
            <Pill key={value} className="border-transparent bg-white/[0.04] text-white/45">{label}</Pill>
          ))}
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {withoutSleepCompanion(disciplines).map((discipline) => {
          const target = targetForDate(discipline, "9999-12-31");
          const quitting = isQuitDiscipline(discipline);
          const count = counts.get(discipline.id) ?? 0;
          const disabled = !discipline.enabled || Boolean(discipline.archivedAt);
          return (
            <Card key={discipline.id} className={cn("flex flex-col p-4 transition-opacity", disabled && "opacity-55")}>
              <div className="flex items-start gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}
                >
                  <DisciplineIcon name={discipline.icon} size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[14px] font-medium leading-snug text-white/90">{discipline.name}</p>
                  <p className="mt-0.5 break-words text-[11px] leading-4 text-white/35">
                    {discipline.id === "sleep" ? "Bedtime and wake up, together." : discipline.description || "No description"}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!disabled}
                  aria-label={`${disabled ? "Enable" : "Disable"} ${discipline.name}`}
                  onClick={() => void toggle(discipline)}
                  className={cn(
                    "relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors duration-200 ease-[var(--ease-soft)]",
                    !disabled ? "border-[#7a2ff2]/40 bg-[#7a2ff2]/80" : "border-white/[0.12] bg-white/[0.06]"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-[left] duration-200 ease-[var(--ease-soft)]",
                      !disabled ? "left-[1.15rem]" : "left-0.5"
                    )}
                  />
                </button>
              </div>

              {/* Metadata stays grey. Colour is kept for state, not for tags. */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {quitting ? (
                  <Pill tone="warning">Quit a habit</Pill>
                ) : (
                  <Pill>{TRACKING_LABELS[discipline.tracking]}</Pill>
                )}
                <Pill>{discipline.kind === "builtin" ? "Built-in" : "Custom"}</Pill>
                <Pill>{count} {quitting ? (count === 1 ? "log" : "logs") : count === 1 ? "entry" : "entries"}</Pill>
              </div>

              <p className="mt-3 text-[11.5px] text-white/45">
                {quitting ? (
                  <>
                    <span className="text-white/30">Goal · </span>
                    Log only when it happens. Days without a log count as clean · since {formatDate(quitStartKey(discipline))}
                  </>
                ) : (
                  <>
                    <span className="text-white/30">Target · </span>
                    {targetLabel(target)}
                    {target.daysPerWeek ? ` · ${target.daysPerWeek} days a week` : ""}
                  </>
                )}
              </p>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                <Button size="sm" variant="ghost" onClick={() => openEdit(discipline)}>
                  <Pencil size={13} /> Edit
                </Button>
                {discipline.kind === "custom" ? (
                  <Button
                    size="sm"
                    variant={confirmDeleteId === discipline.id ? "danger" : "ghost"}
                    onClick={() => void remove(discipline)}
                  >
                    <Trash2 size={13} /> {confirmDeleteId === discipline.id ? "Confirm delete" : "Delete"}
                  </Button>
                ) : (
                  <span className="pr-1 text-[9.5px] text-white/20">Editable defaults</span>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <ErrorText>{error && !formOpen ? error : undefined}</ErrorText>

      <Sheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : "New discipline"}
        description={
          editing
            ? form.mode === "quit"
              ? "The goal stays the same. You can change the start date to include earlier progress; clean days and logs recalculate automatically."
              : "Target changes start today and join this discipline's target history."
            : "Choose whether you are building a habit or quitting one."
        }
        wide
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 text-[10px] leading-snug text-white/25">{editing ? "History is preserved" : "Saved locally"}</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={() => void save()}>{editing ? "Save changes" : "Create discipline"}</Button>
            </div>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {editing ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 sm:col-span-2">
              <p className="text-[11px] leading-4 text-white/45">
                Goal · Mode is chosen when you create a discipline.
              </p>
              <Pill tone={form.mode === "quit" ? "warning" : "neutral"}>
                {form.mode === "quit" ? "Quit a habit" : "Build a habit"}
              </Pill>
            </div>
          ) : (
            <Field label="Goal" className="sm:col-span-2" hint={form.mode === "quit" ? "Only log it when it happens. A finished day with no log counts as a clean day; today stays in progress until it ends." : "Log progress toward a daily or weekly target."}>
              <SegmentedControl
                label="Goal"
                value={form.mode}
                options={[
                  { value: "build", label: "Build a habit" },
                  { value: "quit", label: "Quit a habit" }
                ]}
                onChange={(mode) => setForm({ ...form, mode })}
              />
            </Field>
          )}
          <Field label="Name" className="sm:col-span-2">
            <Input value={form.name} placeholder={form.mode === "quit" ? "Quit coffee" : "Evening walk"} maxLength={40} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Description" className="sm:col-span-2">
            <Textarea rows={2} value={form.description} placeholder={form.mode === "quit" ? "Why you want to stop" : "Why this matters to you"} maxLength={140} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          {form.mode === "build" ? (
            <>
              <Field label="Tracking" hint={TRACKING_HINTS[form.tracking]}>
                <Select value={form.tracking} onChange={(event) => setForm({ ...form, tracking: event.target.value as TrackingType })}>
                  {Object.entries(TRACKING_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Unit" hint="Shown in stats, e.g. ml, pages, reps, sessions.">
                <Input value={form.unit} maxLength={12} onChange={(event) => setForm({ ...form, unit: event.target.value })} />
              </Field>
              <Field label="Target amount">
                <Input type="number" min="0" inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
              </Field>
              <Field label="Target period">
                <Select value={form.period} onChange={(event) => setForm({ ...form, period: event.target.value as TargetPeriod })}>
                  <option value="daily">Per day</option>
                  <option value="weekly">Per week</option>
                </Select>
              </Field>
              <Field label="Days per week (optional)" hint="For flexible weekly targets, like 4 workouts a week.">
                <Input type="number" min="1" max="7" inputMode="numeric" value={form.daysPerWeek} placeholder="—" onChange={(event) => setForm({ ...form, daysPerWeek: event.target.value })} />
              </Field>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 sm:col-span-2">
                <p className="text-[11.5px] leading-relaxed text-white/50">
                  You only log it when it happens. Days with no log count as clean after they end, today stays in progress, and each log breaks the streak.
                </p>
              </div>
              <Field label="When did you start tracking?" className="sm:col-span-2">
                <SegmentedControl
                  label="When did you start tracking?"
                  value={form.quitStart}
                  options={[
                    { value: "today", label: "Start today" },
                    { value: "date", label: "I already started" }
                  ]}
                  onChange={(quitStart) => setForm({ ...form, quitStart })}
                />
              </Field>
              {form.quitStart === "date" ? (
                <>
                  <Field label="Start date" hint="Days before this date stay blank. Choose the day you began tracking.">
                    <Input
                      type="date"
                      max={todayKey()}
                      value={form.startedOn}
                      onChange={(event) => setForm({ ...form, startedOn: event.target.value })}
                    />
                  </Field>
                  {form.startedOn && form.startedOn < todayKey() ? (
                    <Field
                      label="Were all days since then habit-free?"
                      className="sm:col-span-1"
                      hint={
                        form.pastClean === "yes"
                          ? "Those days count as clean days in your streak."
                          : "Past days stay blank. After saving, add a log for each day you slipped."
                      }
                    >
                      <SegmentedControl
                        label="Past days"
                        value={form.pastClean}
                        options={[
                          { value: "yes", label: "Yes, habit-free" },
                          { value: "no", label: "No, I slipped" }
                        ]}
                        onChange={(pastClean) => setForm({ ...form, pastClean })}
                      />
                    </Field>
                  ) : null}
                </>
              ) : null}
            </>
          )}
          <Field label="Accent colour">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Use ${color}`}
                  aria-pressed={form.color === color}
                  onClick={() => setForm({ ...form, color })}
                  className={cn("h-7 w-7 rounded-full border-2 transition-transform", form.color === color ? "scale-110 border-white/80" : "border-transparent hover:scale-105")}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </Field>
          <Field label="Icon" className="sm:col-span-2">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {DISCIPLINE_ICON_NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={form.icon === name}
                  onClick={() => setForm({ ...form, icon: name })}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg border transition-colors",
                    form.icon === name ? "border-white/30 bg-white/[0.10] text-white" : "border-white/[0.06] bg-white/[0.02] text-white/45 hover:text-white/80"
                  )}
                >
                  <DisciplineIcon name={name} size={15} />
                </button>
              ))}
            </div>
          </Field>
        </div>
        <ErrorText>{error && formOpen ? error : undefined}</ErrorText>
      </Sheet>
    </div>
  );
}
