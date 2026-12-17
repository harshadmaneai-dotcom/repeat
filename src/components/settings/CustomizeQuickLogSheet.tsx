import * as React from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical } from "lucide-react";
import type { Discipline, QuickLogSettings } from "../../lib/types";
import { allQuickLogItems, moveQuickLogItem, quickLogSettingsFor, reorderQuickLogItems } from "../../lib/quickLog";
import { setSetting } from "../../lib/repo";
import { Sheet } from "../ui/sheet";
import { DisciplineIcon } from "../ui/discipline-icon";
import { ErrorText } from "../ui/field";
import { cn } from "../../lib/utils";

/**
 * Shortcut settings. Order includes hidden items too, so showing a shortcut again
 * returns it to the place the user chose.
 */
export function CustomizeQuickLogSheet({
  open,
  onClose,
  disciplines,
  prefs
}: {
  open: boolean;
  onClose: () => void;
  disciplines: Discipline[];
  prefs: QuickLogSettings;
}) {
  const [order, setOrder] = React.useState<string[]>([]);
  const [hidden, setHidden] = React.useState<string[]>([]);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  const apply = React.useCallback(
    (nextOrder: string[], nextHidden: string[]) => {
      setOrder(nextOrder);
      setHidden(nextHidden);
      setError(null);
      // Keep saved preferences for disciplines that are disabled or missing right now.
      const activeIds = new Set(allQuickLogItems(disciplines, prefs).map((item) => item.id));
      const retainedOrder = prefs.order.filter((id) => !activeIds.has(id));
      void setSetting(
        "quickLog",
        quickLogSettingsFor([...nextOrder, ...retainedOrder], nextHidden)
      ).catch((err) => {
        setError(err instanceof Error ? err.message : "Could not save Quick Log shortcuts.");
      });
    },
    [disciplines, prefs]
  );

  React.useEffect(() => {
    if (!open) return;
    const items = allQuickLogItems(disciplines, prefs);
    setOrder(items.map((discipline) => discipline.id));
    setHidden(prefs.hidden);
    setError(null);
    setDraggingId(null);
    // Only load when the sheet opens. Saving while it is open must not reset a drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const byId = new Map(disciplines.map((discipline) => [discipline.id, discipline]));
  const items = order.map((id) => byId.get(id)).filter((discipline): discipline is Discipline => Boolean(discipline));
  const hiddenSet = new Set(hidden);

  const toggleHidden = (id: string) => {
    const nextHidden = hiddenSet.has(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
    apply(order, nextHidden);
  };

  const move = (id: string, direction: -1 | 1) => {
    apply(moveQuickLogItem(order, id, direction), hidden);
  };

  const onHandlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, id: string) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingId(id);
  };

  const onHandlePointerMove = (event: React.PointerEvent<HTMLButtonElement>, id: string) => {
    if (draggingId !== id) return;
    event.preventDefault();
    const element = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
    const row = element?.closest<HTMLElement>("[data-quicklog-id]");
    const targetId = row?.dataset.quicklogId;
    if (!targetId || targetId === id || !order.includes(targetId)) return;
    const next = reorderQuickLogItems(order, id, targetId);
    if (next !== order) apply(next, hidden);
  };

  const endDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingId(null);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Customize Quick Log"
      description="Choose which shortcuts show on Today. Drag a handle or use the arrows to change their order. Hiding a shortcut never disables its discipline or removes its logs."
      wide
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 text-[10.5px] leading-snug text-white/30">
            {items.length - hiddenSet.size} of {items.length} shortcuts shown
          </span>
          <button
            type="button"
            onClick={() => {
              const activeIds = new Set(items.map((item) => item.id));
              apply(items.map((item) => item.id), hidden.filter((id) => !activeIds.has(id)));
            }}
            className="pressable rounded-full border border-white/[0.08] px-3 py-1.5 text-[11px] text-white/55 transition-colors hover:text-white"
          >
            Show all
          </button>
        </div>
      }
    >
      {items.length ? (
        <div ref={listRef} className="space-y-2">
          {items.map((discipline, index) => {
            const isHidden = hiddenSet.has(discipline.id);
            const isDragging = draggingId === discipline.id;
            return (
              <div
                key={discipline.id}
                data-quicklog-id={discipline.id}
                className={cn(
                  "flex min-w-0 items-center gap-2 rounded-2xl border px-2.5 py-2.5 transition-all",
                  isDragging
                    ? "border-[#7a2ff2]/50 bg-[#7a2ff2]/10"
                    : "border-white/[0.07] bg-white/[0.025]",
                  isHidden && "opacity-55"
                )}
              >
                <button
                  type="button"
                  aria-label={`Drag ${discipline.name} to reorder`}
                  onPointerDown={(event) => onHandlePointerDown(event, discipline.id)}
                  onPointerMove={(event) => onHandlePointerMove(event, discipline.id)}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="pressable flex h-9 w-8 shrink-0 touch-none items-center justify-center rounded-xl text-white/30 transition-colors hover:bg-white/[0.06] hover:text-white/70"
                >
                  <GripVertical size={16} />
                </button>
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}
                >
                  <DisciplineIcon name={discipline.icon} size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[12.5px] font-medium leading-snug text-white/85">{discipline.name}</p>
                  <p className="text-[10px] leading-snug text-white/35">{isHidden ? "Hidden from Quick Log" : "Shown in Quick Log"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`Move ${discipline.name} up`}
                    disabled={index === 0}
                    onClick={() => move(discipline.id, -1)}
                    className="pressable flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-20"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${discipline.name} down`}
                    disabled={index === items.length - 1}
                    onClick={() => move(discipline.id, 1)}
                    className="pressable flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-20"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!isHidden}
                    aria-label={`Show ${discipline.name} in Quick Log`}
                    onClick={() => toggleHidden(discipline.id)}
                    className={cn(
                      "pressable relative ml-1 h-5 w-9 shrink-0 rounded-full border transition-colors",
                      !isHidden ? "border-[#7a2ff2]/40 bg-[#7a2ff2]/80" : "border-white/[0.12] bg-white/[0.06]"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white text-[#5a1bb8] shadow transition-[left]",
                        !isHidden ? "left-[1.15rem]" : "left-0.5"
                      )}
                    >
                      {isHidden ? <EyeOff size={8} /> : <Eye size={8} />}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/[0.09] px-4 py-6 text-center text-[12px] text-white/40">
          Enable a discipline to add a Quick Log shortcut.
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </Sheet>
  );
}
