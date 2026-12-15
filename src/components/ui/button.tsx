import * as React from "react";
import { cn } from "../../lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "bg-[#7a2ff2] text-white hover:bg-[#8f4cf7] shadow-[0_10px_35px_-18px_rgba(122,47,242,0.95)]",
  secondary: "bg-white/[0.07] text-foreground border border-white/[0.08] hover:bg-white/[0.11]",
  ghost: "text-muted-foreground hover:text-foreground hover:bg-white/[0.06]",
  outline: "border border-white/[0.12] text-foreground hover:bg-white/[0.06]",
  danger: "bg-[#f26f4a]/14 text-[#ff9d82] border border-[#f26f4a]/25 hover:bg-[#f26f4a]/20"
};

const sizes: Record<Size, string> = {
  sm: "min-h-9 px-3.5 py-2 text-[13px] leading-tight rounded-xl gap-1.5",
  md: "min-h-11 px-4 py-2.5 text-sm leading-snug rounded-2xl gap-2",
  lg: "min-h-12 px-5 py-3 text-[15px] leading-snug rounded-2xl gap-2",
  icon: "h-10 w-10 rounded-full"
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", type = "button", ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex max-w-full select-none items-center justify-center text-center font-medium transition-[transform,background-color,border-color,color,opacity] duration-200 ease-[var(--ease-soft)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-[#7a2ff2]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#151517]",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
});

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  tone?: "default" | "danger";
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, tone = "default", className, children, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-[#7a2ff2]/70",
        tone === "danger" && "hover:bg-[#f26f4a]/15 hover:text-[#ff9d82]",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});
