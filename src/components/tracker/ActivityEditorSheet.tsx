import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { dateTimeInputValue, parseDateTimeInput } from "../../lib/date";
import { MEAL_OPTIONS } from "../../lib/display";
import { deleteActivity, updateActivity } from "../../lib/repo";
import { formatAmount, isQuitDiscipline, quitActionLabel, quitHabitName } from "../../lib/stats";
import type { Activity, ActivityPatch, Book, Discipline, MealType } from "../../lib/types";
import { Button } from "../ui/button";
import { ErrorText, Field, Input, Select, Textarea } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { DateTimeField } from "./DateTimeField";

export function ActivityEditorSheet({
  activity,
  open,
  onClose,
  disciplinesById,
  booksById
}: {
  activity: Activity | null;
  open: boolean;
  onClose: () => void;
  disciplinesById: Map<string, Discipline>;
  booksById: Map<string, Book>;
}) {
  const [dateTime, setDateTime] = useState("");
  const [amount, setAmount] = useState("");
  const [duration, setDuration] = useState("");
  const [mealType, setMealType] = useState<MealType>("breakfast");
  const [pageStart, setPageStart] = useState("");
  const [pageEnd, setPageEnd] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!activity) return;
    setDateTime(dateTimeInputValue(activity.occurredAt));
    setAmount(activity.value != null ? String(Math.round(activity.value)) : "");
    setDuration(activity.durationSec != null ? String(Math.round(activity.durationSec / 60)) : "");
    setMealType(activity.mealType ?? "breakfast");
    setPageStart(activity.pageStart != null ? String(activity.pageStart) : "");
    setPageEnd(activity.pageEnd != null ? String(activity.pageEnd) : "");
    setNote(activity.note ?? "");
    setError(null);
    setConfirmingDelete(false);
  }, [activity]);

  const lastActivityRef = useRef<Activity | null>(null);
  if (activity) lastActivityRef.current = activity;
  const shown = activity ?? lastActivityRef.current;
  if (!shown) return null;
  const discipline = disciplinesById.get(shown.disciplineId);
  const book = shown.bookId ? booksById.get(shown.bookId) : undefined;
  const isNumeric = shown.tracking === "numeric" || shown.tracking === "custom";
  const isTimed = shown.tracking === "duration" || shown.tracking === "timer";
  const isMeal = shown.mealType != null;
  const isReading = shown.bookId != null;
  const quitting = Boolean(discipline && isQuitDiscipline(discipline));

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      const patch: ActivityPatch = {
        occurredAt: parseDateTimeInput(dateTime),
        note: note.trim() || null
      };
      if (isNumeric) {
        const parsed = Number(amount);
        if (!Number.isFinite(parsed) || parsed < 0) throw new Error("Enter a valid amount.");
        patch.value = parsed;
      }
      if (isTimed) {
        const minutes = Math.max(0, Number(duration) || 0);
        patch.durationSec = Math.round(minutes * 60);
        patch.endedAt = new Date(new Date(patch.occurredAt!).getTime() + Math.round(minutes * 60000)).toISOString();
      }
      if (isMeal) patch.mealType = mealType;
      if (isReading) {
        const start = pageStart ? Number(pageStart) : null;
        const end = pageEnd ? Number(pageEnd) : null;
        patch.pageStart = start;
        patch.pageEnd = end;
        patch.pagesRead = start != null && end != null ? end - start : shown.pagesRead;
        patch.value = patch.pagesRead;
      }
      await updateActivity(shown.id, patch);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that change.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    setSaving(true);
    try {
      await deleteActivity(shown.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete that activity.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={quitting && discipline ? quitActionLabel(discipline) : discipline?.name ?? "Activity"}
      description={
        book
          ? `Reading · ${book.title}`
          : quitting && discipline
            ? `Logged ${quitHabitName(discipline)} · edit the time, move it to another day, or delete it`
            : shown.tracking === "moment"
              ? "Moment of the day"
              : formatAmount(shown.value ?? shown.durationSec ?? 0, shown.unit ?? "")
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant={confirmingDelete ? "danger" : "ghost"} size="sm" onClick={remove} disabled={saving}>
            <Trash2 size={14} />
            {confirmingDelete ? "Confirm delete" : "Delete"}
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Date & time">
          <DateTimeField value={dateTime} onChange={setDateTime} label="Date and time" />
        </Field>

        {isMeal ? (
          <Field label="Meal">
            <Select value={mealType} onChange={(event) => setMealType(event.target.value as MealType)}>
              {MEAL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {isNumeric && !isReading ? (
          <Field label={`Amount (${shown.unit ?? "units"})`}>
            <Input type="number" min="0" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </Field>
        ) : null}

        {isTimed ? (
          <Field label="Duration (minutes)">
            <Input type="number" min="0" inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} />
          </Field>
        ) : null}

        {isReading ? (
          <div className="fluid-grid">
            <Field label="Start page">
              <Input type="number" min="1" inputMode="numeric" value={pageStart} onChange={(event) => setPageStart(event.target.value)} />
            </Field>
            <Field label="End page" hint={pageStart && pageEnd ? `${Math.max(0, Number(pageEnd) - Number(pageStart))} pages` : undefined}>
              <Input type="number" min="1" inputMode="numeric" value={pageEnd} onChange={(event) => setPageEnd(event.target.value)} />
            </Field>
          </div>
        ) : null}

        <Field label="Note (optional)">
          <Textarea value={note} maxLength={500} placeholder="Anything worth remembering" onChange={(event) => setNote(event.target.value)} />
        </Field>

        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
