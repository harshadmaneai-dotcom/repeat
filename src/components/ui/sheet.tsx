import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

interface ViewportMetrics {
  top: number;
  height: number;
  keyboardOpen: boolean;
}

function readViewport(): ViewportMetrics {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const top = viewport?.offsetTop ?? 0;
  const screenHeight = window.screen?.availHeight ?? window.innerHeight;
  return {
    top,
    height,
    // visualViewport shrinks when edge-to-edge drawing ignores resize; innerHeight
    // also shrinks when adjustResize works. Cover both cases.
    keyboardOpen:
      window.innerHeight - height > 120 ||
      (window.innerWidth <= 1024 && height < screenHeight * 0.72)
  };
}

const FIELD_SELECTOR = "input, textarea, select, [contenteditable='true']";

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  wide = false
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  wide?: boolean;
}) {
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const focusedRef = React.useRef<HTMLElement | null>(null);
  const timersRef = React.useRef<number[]>([]);
  const [metrics, setMetrics] = React.useState<ViewportMetrics>(() => readViewport());

  const clearTimers = React.useCallback(() => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current = [];
  }, []);

  /** Scroll only the sheet body. The page behind the sheet never moves. */
  const revealFocused = React.useCallback(() => {
    const target = focusedRef.current;
    const body = bodyRef.current;
    if (!target || !body || !body.contains(target)) return;
    const field = target.getBoundingClientRect();
    const area = body.getBoundingClientRect();
    const margin = 16;
    if (field.top < area.top + margin) {
      body.scrollTop -= area.top + margin - field.top;
    } else if (field.bottom > area.bottom - margin) {
      body.scrollTop += field.bottom - (area.bottom - margin);
    }
  }, []);

  const scheduleReveal = React.useCallback(() => {
    clearTimers();
    [0, 120, 320].forEach((delay) => {
      timersRef.current.push(window.setTimeout(revealFocused, delay));
    });
  }, [clearTimers, revealFocused]);

  React.useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setMetrics(readViewport());
    focusedRef.current = null;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const update = () => {
      setMetrics(readViewport());
      if (focusedRef.current) scheduleReveal();
    };
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      document.body.style.overflow = previous;
      clearTimers();
    };
  }, [open, onClose, scheduleReveal, clearTimers]);

  // Wait for the new visual viewport to lay out, then bring the active field back.
  React.useEffect(() => {
    if (!open || !focusedRef.current) return;
    scheduleReveal();
  }, [metrics.height, metrics.top, open, scheduleReveal]);

  if (!open) return null;

  return createPortal(
    <div
      className="sheet-viewport fixed inset-x-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      style={{ top: metrics.top, height: metrics.height, bottom: "auto" }}
    >
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 animate-fade bg-black/70 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-keyboard={metrics.keyboardOpen ? "true" : "false"}
        onFocusCapture={(event) => {
          const target = event.target as HTMLElement;
          if (!target.matches?.(FIELD_SELECTOR)) return;
          if (!bodyRef.current?.contains(target)) return;
          focusedRef.current = target;
          scheduleReveal();
        }}
        className={cn(
          "sheet-dialog relative z-10 flex max-h-full w-full min-w-0 max-w-full animate-sheet flex-col overflow-hidden rounded-t-[28px] border border-white/[0.08] bg-[#1a1a1e] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] sm:rounded-[28px]",
          wide ? "sm:max-w-[min(42rem,calc(100vw-3rem))]" : "sm:max-w-[min(32rem,calc(100vw-3rem))]",
          className
        )}
      >
        <div className="max-h-[36%] shrink-0 overflow-y-auto border-b border-white/[0.06] px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-[17px] font-semibold leading-snug tracking-tight text-white">{title}</h2>
              {description ? <p className="mt-1 break-words text-[12.5px] leading-5 text-white/45">{description}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <X size={17} />
            </button>
          </div>
        </div>
        <div
          ref={bodyRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
        >
          {children}
        </div>
        {footer ? (
          <div className="sheet-footer max-h-[45%] shrink-0 overflow-y-auto border-t border-white/[0.06] px-5 pt-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
