import { Fragment } from "react";
import { Clock3 } from "lucide-react";
import { gapBetween, formatTime } from "../../lib/date";
import { activityDetail, activityTitle } from "../../lib/display";
import { isQuitDiscipline } from "../../lib/stats";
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
      <div className="flex items-start gap-2.5 rounded-2xl border border-dashed border-white/[0.09] px-4 py-6 text-[12.5px] leading-5 text-white/35">
        <Clock3 size={15} className="mt-0.5 shrink-0" />
        <span className="min-w-0">{emptyLabel}</span>
      </div>
    );
  }

  return (
    <ol className="relative">
      {activities.map((activity, index) => {
        const discipline = disciplinesById.get(activity.disciplineId);
        const book = activity.bookId ? booksById?.get(activity.bookId) : undefined;
        const gap = showGaps && index > 0 ? gapBetween(activities[index - 1]!.occurredAt, activity.occurredAt) : null;
        const title = activityTitle(activity, discipline?.name ?? "Activity", book?.title, Boolean(discipline && isQuitDiscipline(discipline)));
        const detail = activityDetail(activity, book?.title);
        return (
          <Fragment key={activity.id}>
            {gap ? (
              <li className="mb-1 flex items-center gap-2 pl-1 text-[10px] text-white/25">
                <span className="h-3 w-px bg-white/[0.10]" />
                {gap} gap
              </li>
            ) : null}
            <li>
              <button
                type="button"
                onClick={() => onSelect?.(activity)}
                className="timeline-row group w-full rounded-2xl px-1 py-2 text-left transition-colors hover:bg-white/[0.035]"
              >
                <span className="timeline-meta">
                  <span className="min-w-0 pt-0.5 text-[10.5px] tabular-nums leading-snug text-white/35">
                    {formatTime(activity.occurredAt)}
                  </span>
                  <span className="relative flex w-7 shrink-0 flex-col items-center">
                    <span
                      className="relative z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08]"
                      style={{ backgroundColor: `${discipline?.color ?? "#7a2ff2"}1a` }}
                    >
                      <DisciplineIcon name={discipline?.icon ?? "sparkles"} size={13} color={discipline?.color} />
                    </span>
                    {index < activities.length - 1 ? (
                      <span className="absolute bottom-[-1rem] top-7 w-px bg-white/[0.07]" />
                    ) : null}
                  </span>
                </span>
                <span className="timeline-body pb-1">
                  <span className="block break-words text-[13px] font-medium leading-snug text-white/85">{title}</span>
                  {detail ? (
                    <span className="mt-0.5 block break-words text-[11.5px] leading-snug text-white/35">{detail}</span>
                  ) : null}
                  {activity.mealType && activity.note ? (
                    <span className="mt-0.5 block break-words text-[11px] leading-snug text-white/25">{activity.note}</span>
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
