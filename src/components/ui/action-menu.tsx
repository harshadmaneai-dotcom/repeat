import * as React from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { cn } from "../../lib/utils";
import { useKeyboardViewport } from "../../lib/keyboard";
import { MOTION, usePresence } from "../../lib/motion";

export interface ActionMenuItem {
  label: string;
  icon?: React.ReactNode;
  tone?: "default" | "danger";
  onSelect: () => void;
}

/** Small overflow menu used on cards. It stays inside the visible viewport above the keyboard. */
export function ActionMenu({
  label,
  items,
  triggerClassName
}: {
  label: string;
  items: ActionMenuItem[];
  triggerClassName?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const { mounted, state } = usePresence(open, MOTION.menuExit);
  const viewport = useKeyboardViewport(open);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [position, setPosition] = React.useState({ left: 8, top: 8, width: 190, maxHeight: 240, origin: "top center" });

  const positionMenu = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportTop = viewport.top;
    const viewportBottom = viewport.top + viewport.height;
    const width = Math.min(Math.max(196, rect.width), Math.max(160, viewportWidth - 16));
    const left = Math.max(8, Math.min(rect.right - width, viewportWidth - width - 8));
    const below = viewportBottom - rect.bottom - 10;
    const above = rect.top - viewportTop - 10;
    const placeAbove = below < 180 && above > below;
    const maxHeight = Math.max(120, Math.min(300, (placeAbove ? above : below) - 2));
    setPosition({
      left,
      width,
      maxHeight,
      top: placeAbove ? Math.max(viewportTop + 8, rect.top - maxHeight - 6) : rect.bottom + 6,
      origin: placeAbove ? "bottom center" : "top center"
    });
  }, [viewport.height, viewport.top]);

  React.useEffect(() => {
    if (!open) return;
    positionMenu();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", positionMenu, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", positionMenu, true);
    };
  }, [open, positionMenu]);

  React.useEffect(() => {
    if (open) positionMenu();
  }, [open, positionMenu, viewport.height, viewport.top]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/55 hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-[#7a2ff2]/70",
          open && "bg-white/[0.07] text-white",
          triggerClassName
        )}
      >
        <MoreHorizontal size={17} />
      </button>
      {mounted
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={label}
              data-state={state}
              className="menu-surface fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--color-sheet-border)] bg-[#202024] p-1.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)]"
              style={{
                left: position.left,
                top: position.top,
                width: position.width,
                maxHeight: position.maxHeight,
                transformOrigin: position.origin
              }}
            >
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={cn(
                    "pressable flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12.5px] font-medium",
                    item.tone === "danger"
                      ? "text-[#ff9d82] hover:bg-[#f26f4a]/12"
                      : "text-white/75 hover:bg-white/[0.07] hover:text-white"
                  )}
                >
                  {item.icon ? <span className="shrink-0 opacity-75">{item.icon}</span> : null}
                  <span className="min-w-0 break-words">{item.label}</span>
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
