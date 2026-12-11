import { Fragment } from "react";
import { Clock3 } from "lucide-react";
import { gapBetween, formatTime } from "../../lib/date";
import { activityDetail, activityTitle } from "../../lib/display";
import type { Activity, Book, Discipline } from "../../lib/types";
import { DisciplineIcon } from "../ui/discipline-icon";

export function DayTimeline({
  activities,
  disciplinesById,
  booksById,
  onSelect,
  showGaps = true,
  emptyLabel = "Nothing logged yet."
}: {
  activities: Activity[];
  disciplinesById: Map<string, Discipline>;
  booksById?: Map<string, Book>;
  onSelect?: (activity: Activity) => void;
  showGaps?: boolean;
  emptyLabel?: string;
}) {
  if (!activities.length) {
    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-white/[0.09] px-4 py-6 text-[12.5px] text-white/35">
        <Clock3 size={15} />
        {emptyLabel}
      </div>
    );
  }

  return (
    <ol className="relative">
      {activities.map((activity, index) => {
        const discipline = disciplinesById.get(activity.disciplineId);
        const book = activity.bookId ? booksById?.get(activity.bookId) : undefined;
        const gap = showGaps && index > 0 ? gapBetween(activities[index - 1]!.occurredAt, activity.occurredAt) : null;
        const title = activityTitle(activity, discipline?.name ?? "Activity", book?.title);
        const detail = activityDetail(activity, book?.title);
        return (
          <Fragment key={activity.id}>
            {gap ? (
              <li className="mb-2 ml-[3.4rem] flex items-center gap-2 text-[10px] text-white/25">
                <span className="h-3 w-px bg-white/[0.10]" />
                {gap} gap
              </li>
            ) : null}
            <li>
              <button
                type="button"
                onClick={() => onSelect?.(activity)}
                className="group flex w-full gap-3 rounded-2xl px-1 py-1.5 text-left transition-colors hover:bg-white/[0.035]"
              >
                <span className="w-11 shrink-0 pt-0.5 text-right text-[10.5px] tabular-nums text-white/35">
                  {formatTime(activity.occurredAt)}
                </span>
                <span className="relative flex w-7 shrink-0 flex-col items-center">
                  <span
                    className="relative z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08]"
                    style={{ backgroundColor: `${discipline?.color ?? "#7a2ff2"}1a` }}
                  >
                    <DisciplineIcon name={discipline?.icon ?? "sparkles"} size={13} color={discipline?.color} />
                  </span>
                  {index < activities.length - 1 ? <span className="absolute bottom-[-0.5rem] top-7 w-px bg-white/[0.07]" /> : null}
                </span>
                <span className="min-w-0 flex-1 pb-3">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-medium text-white/85">{title}</span>
                    <span className="shrink-0 text-[10px] text-white/20 opacity-0 transition-opacity group-hover:opacity-100">
                      Edit
                    </span>
                  </span>
                  {detail ? <span className="mt-0.5 block truncate text-[11.5px] text-white/35">{detail}</span> : null}
                  {activity.mealType && activity.note ? (
                    <span className="mt-0.5 block truncate text-[11px] text-white/25">{activity.note}</span>
                  ) : null}
                </span>
              </button>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
