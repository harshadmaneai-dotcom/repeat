import { useEffect, useMemo, useState } from "react";
import { addDays, addMonths } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { formatDate, formatDateTime, formatMonthHeading, monthGrid, toDateKey, todayKey } from "../../lib/date";
import { Button } from "../ui/button";
import { Sheet } from "../ui/sheet";
import { cn } from "../../lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function parseValue(value: string): { dateKey: string; hour: number; minute: number } {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    return { dateKey: toDateKey(now), hour: now.getHours(), minute: now.getMinutes() };
  }
  return { dateKey: toDateKey(date), hour: date.getHours(), minute: date.getMinutes() };
}

function toValue(parts: { dateKey: string; hour: number; minute: number }): string {
  return `${parts.dateKey}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/**
 * A day and a time in one control. The native browser field follows the device
 * locale, so this picker keeps the DD/MM/YYYY format every time.
 */
export function DateTimeField({
  value,
  onChange,
  label = "Date and time"
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => parseValue(value));
  const [month, setMonth] = useState(() => new Date(`${parseValue(value).dateKey}T12:00:00`));

  // Follow the value when it changes from outside (e.g. "Use now").
  useEffect(() => {
    if (!open) setDraft(parseValue(value));
  }, [value, open]);

  const openPicker = () => {
    const parts = parseValue(value);
    setDraft(parts);
    setMonth(new Date(`${parts.dateKey}T12:00:00`));
    setOpen(true);
  };

  const today = todayKey();
  const yesterday = toDateKey(addDays(new Date(), -1));
  const days = useMemo(() => monthGrid(month, 1), [month]);
  const now = new Date();
  const isToday = draft.dateKey === today;
  const isFutureTime = (hour: number, minute: number) =>
    isToday && (hour > now.getHours() || (hour === now.getHours() && minute > now.getMinutes()));

  const setHour = (hour: number) => {
    const next = ((hour % 24) + 24) % 24;
    setDraft((current) => ({ ...current, hour: next }));
  };
  const setMinute = (minute: number) => {
    const next = ((minute % 60) + 60) % 60;
    setDraft((current) => ({ ...current, minute: next }));
  };
  const setMeridiem = (meridiem: "AM" | "PM") => {
    const hour12 = draft.hour % 12;
    setDraft((current) => ({ ...current, hour: hour12 + (meridiem === "PM" ? 12 : 0) }));
  };
  const setDate = (dateKey: string) => {
    setDraft((current) => ({ ...current, dateKey }));
  };
  const useNow = () => {
    const current = new Date();
    const next = {
      dateKey: toDateKey(current),
      hour: current.getHours(),
      minute: current.getMinutes()
    };
    setDraft(next);
    setMonth(new Date(`${next.dateKey}T12:00:00`));
  };

  const confirm = () => {
    onChange(toValue(draft));
    setOpen(false);
  };

  const label12 = draft.hour % 12 === 0 ? 12 : draft.hour % 12;
  const meridiem = draft.hour < 12 ? "AM" : "PM";

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        aria-label={label}
        className="field flex items-center justify-between gap-2 text-left transition-colors hover:border-white/20"
      >
        <span className="flex min-w-0 items-center gap-2">
          <CalendarDays size={15} className="shrink-0 text-white/35" />
          <span className="truncate text-[13px]">{formatDateTime(value)}</span>
        </span>
        <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-white/45">Change</span>
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        description="Pick the day, then the time. It is saved exactly as you set it."
        footer={
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-[11px] text-white/40">{formatDateTime(toValue(draft))}</span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={confirm}>
                Set time
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-wrap gap-2">
          {[
            { label: "Now", onClick: useNow },
            { label: "Today", onClick: () => setDate(today) },
            { label: "Yesterday", onClick: () => setDate(yesterday) }
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onClick}
              className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[12px] text-white/65 transition-colors hover:border-[#7a2ff2]/40 hover:text-white"
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setMonth((current) => addMonths(current, -1))}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/[0.07] hover:text-white"
            >
              <ChevronLeft size={16} />
            </button>
            <p className="text-[12.5px] font-medium text-white/80">{formatMonthHeading(month)}</p>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setMonth((current) => addMonths(current, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/[0.07] hover:text-white"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1">
            {WEEKDAYS.map((name) => (
              <div key={name} className="py-1 text-center text-[9.5px] font-medium uppercase tracking-[0.06em] text-white/25">
                {name.slice(0, 2)}
              </div>
            ))}
            {days.map((day) => {
              const selected = day.key === draft.dateKey;
              const future = day.key > today;
              return (
                <button
                  key={day.key}
                  type="button"
                  disabled={future}
                  onClick={() => setDate(day.key)}
                  aria-label={`${formatDate(day.key)}${day.isToday ? ", today" : ""}`}
                  aria-pressed={selected}
                  className={cn(
                    "flex h-9 items-center justify-center rounded-xl text-[12px] transition-colors",
                    selected
                      ? "bg-[#7a2ff2] font-semibold text-white"
                      : day.inMonth
                        ? "text-white/75 hover:bg-white/[0.07]"
                        : "text-white/25 hover:bg-white/[0.04]",
                    !selected && day.isToday && "ring-1 ring-[#7a2ff2]/50",
                    future && "cursor-not-allowed opacity-30 hover:bg-transparent"
                  )}
                >
                  {Number(day.key.slice(8))}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
          <p className="text-[10.5px] uppercase tracking-[0.12em] text-white/30">Time</p>
          <div className="mt-2 flex items-center justify-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-1.5 py-1">
              <button
                type="button"
                aria-label="Earlier hour"
                onClick={() => setHour(draft.hour - 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <Minus size={13} />
              </button>
              <span className="w-8 text-center text-[16px] font-semibold tabular-nums text-white">{label12}</span>
              <button
                type="button"
                aria-label="Later hour"
                onClick={() => setHour(draft.hour + 1)}
                disabled={isFutureTime(draft.hour + 1, draft.minute)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-25"
              >
                <Plus size={13} />
              </button>
            </div>

            <span className="text-[16px] text-white/30">:</span>

            <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-1.5 py-1">
              <button
                type="button"
                aria-label="Earlier minute"
                onClick={() => setMinute(draft.minute - 5)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <Minus size={13} />
              </button>
              <span className="w-8 text-center text-[16px] font-semibold tabular-nums text-white">{pad(draft.minute)}</span>
              <button
                type="button"
                aria-label="Later minute"
                onClick={() => setMinute(draft.minute + 5)}
                disabled={isFutureTime(draft.hour, draft.minute + 5)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-25"
              >
                <Plus size={13} />
              </button>
            </div>

            <div className="flex gap-1 rounded-xl bg-white/[0.05] p-1">
              {(["AM", "PM"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={meridiem === option}
                  onClick={() => setMeridiem(option)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                    meridiem === option ? "bg-white/[0.12] text-white" : "text-white/40 hover:text-white/70"
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Sheet>
    </>
  );
}
