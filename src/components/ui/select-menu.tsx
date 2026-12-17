import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";
import { useKeyboardViewport } from "../../lib/keyboard";
import { MOTION, usePresence } from "../../lib/motion";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

/**
 * A themed listbox. The menu is portaled and positioned against the trigger so
 * a scrollable sheet never clips it.
 */
export function ThemeSelect({
  value,
  options,
  onChange,
  label,
  hint,
  className,
  placeholder = "Choose an option"
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  label: string;
  hint?: string;
  className?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const { mounted, state } = usePresence(open, MOTION.menuExit);
  const viewport = useKeyboardViewport(open);
  const [position, setPosition] = React.useState({ left: 0, top: 0, width: 260, maxHeight: 280, origin: "top center" });
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const typeahead = React.useRef({ text: "", at: 0 });
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selected = options[selectedIndex];

  const positionMenu = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportTop = viewport.top;
    const viewportBottom = viewport.top + viewport.height;
    const left = Math.max(8, Math.min(rect.left, viewportWidth - Math.min(Math.max(rect.width, 220), viewportWidth - 16) - 8));
    const width = Math.min(Math.max(rect.width, 220), viewportWidth - left - 8);
    const below = viewportBottom - rect.bottom - 10;
    const above = rect.top - viewportTop - 10;
    const placeAbove = below < 200 && above > below;
    const maxHeight = Math.max(120, Math.min(300, (placeAbove ? above : below) - 4));
    setPosition({
      left,
      width,
      maxHeight,
      top: placeAbove ? Math.max(viewportTop + 8, rect.top - maxHeight - 6) : rect.bottom + 6,
      origin: placeAbove ? "bottom center" : "top center"
    });
  }, [viewport.height, viewport.top]);

  const close = React.useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  React.useEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIndex);
    positionMenu();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScroll = () => positionMenu();
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, positionMenu, selectedIndex]);

  React.useEffect(() => {
    if (open) positionMenu();
  }, [open, positionMenu, viewport.height, viewport.top]);

  React.useEffect(() => {
    if (!open) return;
    const node = menuRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const move = (delta: number) => {
    setActiveIndex((current) => Math.max(0, Math.min(options.length - 1, current + delta)));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) choose(option.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const text = now - typeahead.current.at > 700 ? event.key : typeahead.current.text + event.key;
      typeahead.current = { text, at: now };
      const needle = text.toLocaleLowerCase();
      const match = options.findIndex((option) =>
        option.label.toLocaleLowerCase().startsWith(needle) ||
        option.value.toLocaleLowerCase().startsWith(needle)
      );
      if (match >= 0) setActiveIndex(match);
    }
  };

  return (
    <div className={cn("min-w-0", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={onKeyDown}
        className="field pressable flex min-h-[2.75rem] w-full min-w-0 items-center justify-between gap-2 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[13px] leading-snug text-white/90">{selected?.label ?? placeholder}</span>
          {selected?.description ? (
            <span className="mt-0.5 block break-words text-[10.5px] leading-snug text-white/35">{selected.description}</span>
          ) : null}
        </span>
        <ChevronDown size={14} className={cn("shrink-0 text-white/40 transition-transform duration-150", open && "rotate-180")} />
      </button>
      {hint ? <p className="mt-1.5 break-words text-[11px] leading-4 text-white/35">{hint}</p> : null}

      {mounted
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              aria-label={label}
              tabIndex={-1}
              data-state={state}
              onKeyDown={onKeyDown}
              className="menu-surface fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-white/[0.10] bg-[#202024] p-1.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)]"
              style={{
                left: position.left,
                top: position.top,
                width: position.width,
                maxHeight: position.maxHeight,
                transformOrigin: position.origin
              }}
            >
              {options.map((option, index) => {
                const active = index === activeIndex;
                const isSelected = option.value === value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    data-index={index}
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(option.value)}
                    className={cn(
                      "pressable flex w-full min-w-0 items-start gap-2 rounded-xl px-3 py-2 text-left",
                      active ? "bg-white/[0.08]" : "hover:bg-white/[0.05]"
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={cn("block break-words text-[12.5px] leading-snug", isSelected ? "font-medium text-white" : "text-white/75")}>
                        {option.label}
                      </span>
                      {option.description ? (
                        <span className="mt-0.5 block break-words text-[10.5px] leading-snug text-white/35">{option.description}</span>
                      ) : null}
                    </span>
                    {isSelected ? <Check size={13} className="mt-0.5 shrink-0 text-[#b98cff]" /> : null}
                  </button>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
