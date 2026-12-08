import { cn } from "../../lib/utils";

export function Progress({
  value,
  color = "#2ee6b6",
  className,
  height = 6
}: {
  value: number;
  color?: string;
  className?: string;
  height?: number;
}) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn("w-full overflow-hidden rounded-full bg-white/[0.08]", className)}
      style={{ height }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${pct}%`, backgroundColor: color, boxShadow: `0 0 14px -2px ${color}66` }}
      />
    </div>
  );
}
