import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";
import {
  lockBodyScroll,
  measureTextareaCaretLine,
  revealFieldDelta,
  revealLineDelta,
  useKeyboardViewport,
  usesNativeAndroidKeyboard
} from "../../lib/keyboard";
import { MOTION, usePresence } from "../../lib/motion";

const FIELD_SELECTOR = "input, textarea, select, [contenteditable='true']";
const sheetStack: symbol[] = [];

interface SheetSnapshot {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  wide: boolean;
}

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
  const focusedRef = React.useRef<HTMLElement | null>(null);
  const timersRef = React.useRef<number[]>([]);
  const closeTimerRef = React.useRef<number | null>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  const [closing, setClosing] = React.useState(false);
  const show = open && !closing;
  const { mounted, state, reduced } = usePresence(show, MOTION.sheetExit);
  const metrics = useKeyboardViewport(mounted);
  const nativeAndroid = usesNativeAndroidKeyboard();
  const tokenRef = React.useRef<symbol>(Symbol("sheet"));
  const snapshotRef = React.useRef<SheetSnapshot>({ title, description, children, footer, className, wide });

  // Keep the last open content while the exit transition runs after a save or close.
  if (open) {
    snapshotRef.current = { title, description, children, footer, className, wide };
  }
  const view = snapshotRef.current;

  React.useEffect(() => {
    if (open) setClosing(false);
  }, [open]);

  React.useEffect(() => {
    if (!mounted) return;
    return lockBodyScroll();
  }, [mounted]);

  React.useEffect(() => {
    if (!show) return;
    const token = tokenRef.current;
    sheetStack.push(token);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || sheetStack[sheetStack.length - 1] !== token) return;
      event.preventDefault();
      requestCloseRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const index = sheetStack.lastIndexOf(token);
      if (index >= 0) sheetStack.splice(index, 1);
    };
  }, [show]);

  const clearTimers = React.useCallback(() => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current = [];
  }, []);

  const requestClose = React.useCallback(() => {
    if (!open || closing) return;
    if (reduced) {
      setClosing(true);
      onCloseRef.current();
      return;
    }
    setClosing(true);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, MOTION.sheetExit + 10);
  }, [closing, open, reduced]);
  const requestCloseRef = React.useRef(requestClose);
  requestCloseRef.current = requestClose;

  React.useEffect(
    () => () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      clearTimers();
    },
    [clearTimers]
  );

  /** Scroll only the sheet body. The page behind the sheet never moves. */
  const revealFocused = React.useCallback(() => {
    const target = focusedRef.current;
    const body = bodyRef.current;
    if (!target || !body || !target.isConnected || !body.contains(target)) return;
    const area = body.getBoundingClientRect();
    if (area.height <= 0) return;

    let delta = 0;
    if (target instanceof HTMLTextAreaElement) {
      const line = measureTextareaCaretLine(target);
      if (!line) return;
      delta = revealLineDelta(line, area, 14);
    } else {
      delta = revealFieldDelta(target.getBoundingClientRect(), area, 14);
    }
    if (delta) body.scrollTop += delta;
  }, []);

  const scheduleReveal = React.useCallback(
    (delays: number[] = [0, 140]) => {
      clearTimers();
      for (const delay of delays) {
        timersRef.current.push(window.setTimeout(revealFocused, delay));
      }
    },
    [clearTimers, revealFocused]
  );

  React.useEffect(() => {
    if (!show) return;
    focusedRef.current = null;
    setClosing(false);
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.matches(FIELD_SELECTOR) && bodyRef.current?.contains(active)) {
      focusedRef.current = active;
      scheduleReveal();
    }
    const onSelectionChange = () => {
      const target = focusedRef.current;
      if (target && document.activeElement === target) scheduleReveal([0, 40]);
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      clearTimers();
      focusedRef.current = null;
    };
  }, [show, scheduleReveal, clearTimers]);

  // When the keyboard opens or closes, bring the active field or caret line back once.
  // Per-frame size changes are handled by the native layout, so the modal never chases them.
  const revealKey = nativeAndroid ? `${metrics.keyboardOpen}|${metrics.inset}` : metrics.keyboardOpen;
  React.useEffect(() => {
    if (!show || !focusedRef.current) return;
    scheduleReveal([0, 160]);
  }, [revealKey, show, scheduleReveal]);

  if (!mounted) return null;

  return createPortal(
    <div
      className={cn(
        "sheet-viewport fixed z-50 flex items-end justify-center sm:items-center sm:p-6",
        nativeAndroid ? "inset-0" : "inset-x-0"
      )}
      style={nativeAndroid ? undefined : { top: metrics.top, height: metrics.height, bottom: "auto" }}
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={state === "open" ? 0 : -1}
        data-state={state}
        className="sheet-backdrop absolute inset-0 bg-black/70 backdrop-blur-[3px]"
        onClick={() => requestCloseRef.current()}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={view.title}
        data-keyboard={metrics.keyboardOpen ? "true" : "false"}
        data-state={state}
        onFocusCapture={(event) => {
          const target = event.target as HTMLElement;
          if (!target.matches?.(FIELD_SELECTOR)) return;
          if (!bodyRef.current?.contains(target)) return;
          focusedRef.current = target;
          scheduleReveal();
        }}
        className={cn(
          "sheet-dialog relative z-10 flex max-h-full w-full min-w-0 max-w-full flex-col overflow-hidden rounded-t-[28px] border border-[var(--color-sheet-border)] bg-[var(--color-sheet)] text-[var(--color-sheet-foreground)] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] sm:rounded-[28px]",
          view.wide ? "sm:max-w-[min(42rem,calc(100vw-3rem))]" : "sm:max-w-[min(32rem,calc(100vw-3rem))]",
          view.className
        )}
      >
        <div className="sheet-header max-h-[30%] shrink-0 overflow-y-auto border-b border-[var(--color-sheet-border)] px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-[17px] font-semibold leading-snug tracking-tight text-[var(--color-sheet-foreground)]">
                {view.title}
              </h2>
              {view.description ? (
                <p className="sheet-description mt-1 break-words text-[12.5px] leading-5 text-[var(--color-text-muted)]">
                  {view.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => requestCloseRef.current()}
              aria-label="Close"
              className="pressable -mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--color-text-muted)] transition-colors hover:bg-white/[0.08] hover:text-[var(--color-sheet-foreground)]"
            >
              <X size={17} />
            </button>
          </div>
        </div>
        <div
          ref={bodyRef}
          className="sheet-body min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
          onInputCapture={() => {
            if (focusedRef.current) scheduleReveal([0]);
          }}
          onKeyUpCapture={() => {
            if (focusedRef.current) scheduleReveal([0]);
          }}
          onClickCapture={() => {
            if (focusedRef.current) scheduleReveal([0]);
          }}
          onScrollCapture={(event) => {
            const target = event.target as HTMLElement;
            if (target.matches?.("textarea") && focusedRef.current === target) scheduleReveal([0, 40]);
          }}
        >
          {view.children}
        </div>
        {view.footer ? (
          <div className="sheet-footer max-h-[42%] shrink-0 overflow-y-auto border-t border-[var(--color-sheet-border)] px-5 pt-4">
            {view.footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
