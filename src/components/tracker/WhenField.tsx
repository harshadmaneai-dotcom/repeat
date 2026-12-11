import { DateTimeField } from "./DateTimeField";

/**
 * Every log action carries its own timestamp. This control lets that timestamp be the
 * moment something actually happened instead of the moment it was remembered.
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
  return (
    <div>
      <span className="mb-1.5 block text-[11px] font-medium text-white/50">{label}</span>
      <DateTimeField value={value} onChange={onChange} label={label} />
      <p className="mt-1.5 text-[10.5px] leading-4 text-white/25">
        {hint ?? "Remembering it later is fine — log the time it really happened."}
      </p>
    </div>
  );
}
