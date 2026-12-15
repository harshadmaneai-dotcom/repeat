import * as React from "react";
import { cn } from "../../lib/utils";

export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(function Card(
  { className, ...props },
  ref
) {
  return <div ref={ref} className={cn("surface p-5", className)} {...props} />;
});

export const GlowCard = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { color?: string }
>(function GlowCard({ className, color = "#7a2ff2", style, ...props }, ref) {
  return (
    <div
      ref={ref}
      className={cn("glow-card p-5", className)}
      style={{ "--glow": color, ...style } as React.CSSProperties}
      {...props}
    />
  );
});

export function SectionHeader({
  title,
  description,
  action,
  className
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-3 gap-y-2", className)}>
      <div className="min-w-0 flex-1 basis-[12rem]">
        <h2 className="text-[15px] font-semibold leading-snug tracking-tight text-white">{title}</h2>
        {description ? <p className="mt-1 text-[12.5px] leading-5 text-white/40">{description}</p> : null}
      </div>
      {action ? <div className="max-w-full shrink-0">{action}</div> : null}
    </div>
  );
}
