import { describeDateTimeInput, nowDateTimeValue } from "../../lib/date";
import { Input } from "../ui/field";
import { Button } from "../ui/button";

/**
 * Every log action carries its own timestamp. This control lets that timestamp be
 * the moment something actually happened instead of the moment it was remembered.
 */
export function WhenField({
  value,
  onChange,
  label = "When",
  hint
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  hint?: string;
}) {
  const isNow = value === nowDateTimeValue();
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-white/50">{label}</span>
        <button
          type="button"
          onClick={() => onChange(nowDateTimeValue())}
          className="text-[10.5px] text-white/35 transition-colors hover:text-[#5df0ca]"
        >
          Use now
        </button>
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="datetime-local"
          value={value}
          max={nowDateTimeValue()}
          onChange={(event) => onChange(event.target.value)}
          className="flex-1"
        />
        <span className="shrink-0 rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] text-white/45">
          {isNow ? "Now" : describeDateTimeInput(value)}
        </span>
      </div>
      <p className="mt-1.5 text-[10.5px] leading-4 text-white/25">
        {hint ?? "Remembering it later is fine — log the time it really happened."}
      </p>
    </div>
  );
}

/** Convenience for callers that want a plain "log now" button beside the field. */
export function NowButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick} disabled={disabled}>
      Log for now
    </Button>
  );
}
