import { ArrowUpRight, Check } from "lucide-react";
import type { Discipline } from "../../lib/types";
import type { ProgressSummary } from "../../lib/stats";
import { formatAmount } from "../../lib/stats";
import { Card } from "../ui/card";
import { Progress } from "../ui/progress";
import { DisciplineIcon } from "../ui/discipline-icon";
import { Pill } from "../ui/misc";

function amountLine(progress: ProgressSummary, isMoment: boolean) {
  if (isMoment) return progress.met ? "Logged today" : "Not logged yet";
  return `${formatAmount(progress.current, progress.unit)} of ${formatAmount(progress.target, progress.unit)}${
    progress.period === "weekly" ? " this week" : ""
  }`;
}

export function DisciplineCard({
  discipline,
  progress,
  dateLabel,
  onOpen,
  compact = false
}: {
  discipline: Discipline;
  progress: ProgressSummary;
  dateLabel: string;
  onOpen: () => void;
  compact?: boolean;
}) {
  const isMoment = discipline.tracking === "moment";

  // Compact: the Today list. One name, one line of detail, one bar. Nothing repeats.
  if (compact) {
    return (
      <button type="button" onClick={onOpen} className="group block h-full w-full text-left">
        <Card className="flex h-full flex-col p-4 transition-[transform,background-color,border-color] duration-200 ease-[var(--ease-soft)] group-hover:border-white/[0.12] group-hover:bg-[#1c1c20] group-active:scale-[0.985] lg:group-hover:-translate-y-0.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-white">{discipline.name}</h3>
              <p className="mt-0.5 line-clamp-1 text-[11.5px] text-white/40">{discipline.description}</p>
            </div>
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-black/20"
              style={{ color: discipline.color }}
            >
              <DisciplineIcon name={discipline.icon} size={14} />
            </span>
          </div>

          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="truncate text-[10.5px] text-white/40">{amountLine(progress, isMoment)}</span>
              {progress.met ? (
                <Pill tone="success" className="shrink-0">
                  <Check size={10} /> Met
                </Pill>
              ) : (
                <span className="shrink-0 text-[10.5px] tabular-nums text-white/40">{progress.pct}%</span>
              )}
            </div>
            <Progress value={progress.pct} color={discipline.color} height={4} />
          </div>

          <div className="mt-auto flex justify-end pt-3">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/35 transition-colors group-hover:text-white/70">
              Open <ArrowUpRight size={11} />
            </span>
          </div>
        </Card>
      </button>
    );
  }

  return (
    <button type="button" onClick={onOpen} className="group block h-full w-full text-left">
      <Card className="flex h-full flex-col p-5 transition-[transform,background-color,border-color] duration-200 ease-[var(--ease-soft)] group-hover:border-white/[0.12] group-hover:bg-[#1c1c20] group-active:scale-[0.985] lg:group-hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[10.5px] text-white/40">{dateLabel}</span>
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.06] bg-black/20"
            style={{ color: discipline.color }}
          >
            <DisciplineIcon name={discipline.icon} size={14} />
          </span>
        </div>

        <div className="mt-5 text-center">
          <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-white">{discipline.name}</h3>
          <p className="mt-0.5 line-clamp-1 text-[11.5px] text-white/40">{discipline.description}</p>
        </div>

        <div className="mt-6">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-white/70">Progress</span>
            <span className="text-[11px] tabular-nums text-white/60">{progress.pct}%</span>
          </div>
          <Progress value={progress.pct} color={discipline.color} height={5} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate text-[10.5px] text-white/35">{amountLine(progress, isMoment)}</span>
            {progress.met ? (
              <Pill tone="success" className="shrink-0">
                <Check size={10} /> Met
              </Pill>
            ) : null}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="truncate text-[10px] text-white/25">{progress.targetLabel}</span>
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/40 transition-colors group-hover:text-white/75">
            Open <ArrowUpRight size={11} />
          </span>
        </div>
      </Card>
    </button>
  );
}
