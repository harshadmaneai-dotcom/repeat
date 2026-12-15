import * as React from "react";
import { cn } from "../../lib/utils";

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  className
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-white/[0.05] p-1", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-xl px-3 py-1.5 text-[12px] font-medium transition-colors",
              active ? "bg-white/[0.10] text-white shadow-sm" : "text-white/45 hover:text-white/75"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Pill({
  children,
  tone = "neutral",
  className
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "accent";
  className?: string;
}) {
  const tones = {
    neutral: "bg-white/[0.06] text-white/55 border-white/[0.07]",
    success: "bg-[#2ee6b6]/10 text-[#6df3d2] border-[#2ee6b6]/20",
    warning: "bg-[#f2b544]/10 text-[#ffd27a] border-[#f2b544]/20",
    danger: "bg-[#f26f4a]/10 text-[#ff9b80] border-[#f26f4a]/20",
    accent: "bg-[#4d8df7]/10 text-[#8db8ff] border-[#4d8df7]/20"
  } as const;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-medium leading-tight",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatTile({
  label,
  value,
  note,
  color,
  className,
  valueClassName
}: {
  label: string;
  value: React.ReactNode;
  note?: string;
  color?: string;
  className?: string;
  valueClassName?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-3", className)}>
      <p className="text-[11px] leading-snug text-white/40">{label}</p>
      <p
        className={cn("mt-1.5 break-words text-[20px] font-semibold leading-7 tracking-tight text-white", valueClassName)}
        style={color ? { color } : undefined}
      >
        {value}
      </p>
      {note ? <p className="mt-0.5 text-[11px] leading-snug text-white/35">{note}</p> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-white/[0.10] px-6 py-10 text-center">
      {icon ? <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.05] text-white/40">{icon}</div> : null}
      <p className="text-[14px] font-medium text-white/80">{title}</p>
      {description ? <p className="mt-1 max-w-xs text-[12.5px] leading-5 text-white/40">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 pb-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0 sm:flex-1 sm:basis-[14rem]">
        {eyebrow ? <p className="text-[11px] font-medium leading-snug tracking-[0.02em] text-white/40">{eyebrow}</p> : null}
        <h1 className="mt-1 break-words text-[26px] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[30px]">{title}</h1>
        {description ? <p className="mt-1 max-w-[42rem] text-[13px] leading-5 text-white/45">{description}</p> : null}
      </div>
      {action ? <div className="max-w-full shrink-0 sm:pb-1">{action}</div> : null}
    </header>
  );
}
