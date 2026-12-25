import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye, EyeOff, GripVertical } from "lucide-react";
import type { Discipline, QuickLogGroup, QuickLogSettings } from "../../lib/types";
import {
  allQuickLogGroups,
  allQuickLogItems,
  moveQuickLogItem,
  quickLogSettingsFor,
  reorderQuickLogItems
} from "../../lib/quickLog";
import { targetForDate, targetLabel } from "../../lib/stats";
import { setSetting } from "../../lib/repo";
import { Sheet } from "../ui/sheet";
import { DisciplineIcon } from "../ui/discipline-icon";
import { ErrorText } from "../ui/field";
import { cn } from "../../lib/utils";

/**
 * Shortcut settings. Each group keeps its own order, including hidden items, so
 * showing a shortcut again returns it to the place the user chose. Moving a group
 * only changes Quick Log; the discipline and all its logs stay untouched.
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
  const [daily, setDaily] = React.useState<string[]>([]);
  const [track, setTrack] = React.useState<string[]>([]);
  const [hidden, setHidden] = React.useState<string[]>([]);
  const [dragging, setDragging] = React.useState<{ id: string; group: QuickLogGroup } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const apply = React.useCallback(
    (nextDaily: string[], nextTrack: string[], nextHidden: string[]) => {
      setDaily(nextDaily);
      setTrack(nextTrack);
      setHidden(nextHidden);
      setError(null);
      // Keep saved preferences for disciplines that are disabled or missing right now.
      const activeIds = new Set(allQuickLogItems(disciplines, prefs).map((item) => item.id));
      const retainedDaily = prefs.daily.filter((id) => !activeIds.has(id));
      const retainedTrack = prefs.track.filter((id) => !activeIds.has(id));
      void setSetting(
        "quickLog",
        quickLogSettingsFor([...nextDaily, ...retainedDaily], [...nextTrack, ...retainedTrack], nextHidden)
      ).catch((err) => {
        setError(err instanceof Error ? err.message : "Could not save Quick Log shortcuts.");
      });
    },
    [disciplines, prefs]
  );

  React.useEffect(() => {
    if (!open) return;
    const groups = allQuickLogGroups(disciplines, prefs);
    setDaily(groups.daily.map((discipline) => discipline.id));
    setTrack(groups.track.map((discipline) => discipline.id));
    setHidden(prefs.hidden);
    setError(null);
    setDragging(null);
    // Only load when the sheet opens. Saving while it is open must not reset a drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const byId = new Map(disciplines.map((discipline) => [discipline.id, discipline]));
  const idsFor = (group: QuickLogGroup) => (group === "daily" ? daily : track);
  const itemsFor = (group: QuickLogGroup) =>
    idsFor(group).map((id) => byId.get(id)).filter((discipline): discipline is Discipline => Boolean(discipline));
  const hiddenSet = new Set(hidden);
  const allItems = [...itemsFor("daily"), ...itemsFor("track")];

  const toggleHidden = (id: string) => {
    const nextHidden = hiddenSet.has(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
    apply(daily, track, nextHidden);
  };

  const move = (group: QuickLogGroup, id: string, direction: -1 | 1) => {
    const next = moveQuickLogItem(idsFor(group), id, direction);
    if (group === "daily") apply(next, track, hidden);
    else apply(daily, next, hidden);
  };

  const moveToGroup = (id: string, to: QuickLogGroup) => {
    if (to === "track") {
      apply(daily.filter((item) => item !== id), [...track.filter((item) => item !== id), id], hidden);
    } else {
      apply([...daily.filter((item) => item !== id), id], track.filter((item) => item !== id), hidden);
    }
  };

  const onHandlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, id: string, group: QuickLogGroup) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging({ id, group });
  };

  const onHandlePointerMove = (event: React.PointerEvent<HTMLButtonElement>, id: string, group: QuickLogGroup) => {
    if (!dragging || dragging.id !== id || dragging.group !== group) return;
    event.preventDefault();
    const element = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
    const row = element?.closest<HTMLElement>("[data-quicklog-id]");
    const targetId = row?.dataset.quicklogId;
    const targetGroup = row?.dataset.quicklogGroup as QuickLogGroup | undefined;
    if (!targetId || targetId === id || targetGroup !== group || !idsFor(group).includes(targetId)) return;
    const next = reorderQuickLogItems(idsFor(group), id, targetId);
    if (next === idsFor(group)) return;
    if (group === "daily") apply(next, track, hidden);
    else apply(daily, next, hidden);
  };

  const endDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(null);
  };

  const renderGroup = (group: QuickLogGroup) => {
    const items = itemsFor(group);
    const title = group === "daily" ? "Daily Targets" : "Just Track";
    const description =
      group === "daily"
        ? "Count toward daily goals. Show progress and whether the target is met."
        : "Record without a target. These stay out of daily goal totals.";
    return (
      <section className="mt-4 first:mt-0">
        <div className="mb-2">
          <h3 className="text-[12px] font-semibold text-white/80">{title}</h3>
          <p className="mt-0.5 text-[10.5px] leading-snug text-white/35">{description}</p>
        </div>
        {items.length ? (
          <div className="space-y-2">
            {items.map((discipline, index) => {
              const isHidden = hiddenSet.has(discipline.id);
              const isDragging = dragging?.id === discipline.id && dragging.group === group;
              const otherGroup = group === "daily" ? "Just Track" : "Daily Targets";
              const target = targetForDate(discipline, "9999-12-31");
              return (
                <div
                  key={discipline.id}
                  data-quicklog-id={discipline.id}
                  data-quicklog-group={group}
                  className={cn(
                    "min-w-0 rounded-2xl border px-2.5 py-2 transition-all",
                    isDragging
                      ? "border-[#7a2ff2]/50 bg-[#7a2ff2]/10"
                      : "border-white/[0.07] bg-white/[0.025]",
                    isHidden && "opacity-55"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Drag ${discipline.name} to reorder`}
                      onPointerDown={(event) => onHandlePointerDown(event, discipline.id, group)}
                      onPointerMove={(event) => onHandlePointerMove(event, discipline.id, group)}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="pressable flex h-9 w-7 shrink-0 touch-none items-center justify-center rounded-xl text-white/30 transition-colors hover:bg-white/[0.06] hover:text-white/70"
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
                      <p className="break-words text-[10px] leading-snug text-white/35">
                        {isHidden
                          ? `Hidden from ${title}`
                          : group === "daily"
                            ? `${targetLabel(target)} · shown`
                            : "Shown · no target"}
                      </p>
                    </div>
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
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 pl-9">
                    <button
                      type="button"
                      onClick={() => moveToGroup(discipline.id, group === "daily" ? "track" : "daily")}
                      className="pressable inline-flex min-h-8 items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-medium text-[#b98cff] transition-colors hover:bg-white/[0.05] hover:text-white"
                    >
                      {group === "daily" ? <ArrowRight size={12} /> : <ArrowLeft size={12} />}
                      Move to {otherGroup}
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Move ${discipline.name} up in ${title}`}
                        disabled={index === 0}
                        onClick={() => move(group, discipline.id, -1)}
                        className="pressable flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-20"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${discipline.name} down in ${title}`}
                        disabled={index === items.length - 1}
                        onClick={() => move(group, discipline.id, 1)}
                        className="pressable flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-20"
                      >
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/[0.09] px-4 py-4 text-center text-[11.5px] text-white/35">
            {group === "daily"
              ? "Move a shortcut here to track it toward a daily goal."
              : "Move Water, Meals or another shortcut here to record it without a target."}
          </div>
        )}
      </section>
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Customize Quick Log"
      description="Group shortcuts into Daily Targets and Just Track. Drag a handle or use the arrows to change order. Moving or hiding a shortcut never disables its discipline or removes its logs."
      wide
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 text-[10.5px] leading-snug text-white/30">
            {allItems.length - hiddenSet.size} of {allItems.length} shortcuts shown
          </span>
          <button
            type="button"
            onClick={() => {
              const activeIds = new Set(allItems.map((item) => item.id));
              apply(daily, track, hidden.filter((id) => !activeIds.has(id)));
            }}
            className="pressable rounded-full border border-white/[0.08] px-3 py-1.5 text-[11px] text-white/55 transition-colors hover:text-white"
          >
            Show all
          </button>
        </div>
      }
    >
      {allItems.length ? (
        <div className="space-y-4">
          {renderGroup("daily")}
          {renderGroup("track")}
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
