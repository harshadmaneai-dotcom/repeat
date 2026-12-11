import { ArrowUpRight, Check } from "lucide-react";
import type { Discipline } from "../../lib/types";
import type { ProgressSummary } from "../../lib/stats";
import { formatAmount } from "../../lib/stats";
import { GlowCard } from "../ui/card";
import { Progress } from "../ui/progress";
import { DisciplineIcon } from "../ui/discipline-icon";
import { Pill } from "../ui/misc";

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
  return (
    <button type="button" onClick={onOpen} className="group block h-full w-full text-left">
      <GlowCard
        color={discipline.color}
        className="flex h-full flex-col p-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-[0.995] sm:p-5"
      >
        <div className="relative z-10 flex items-start justify-between gap-2">
          <span className="text-[10.5px] text-white/45">{dateLabel}</span>
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-black/15"
            style={{ color: discipline.color }}
          >
            <DisciplineIcon name={discipline.icon} size={14} />
          </span>
        </div>

        <div className={compact ? "relative z-10 mt-3" : "relative z-10 mt-5 text-center"}>
          <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-white">{discipline.name}</h3>
          <p className="mt-0.5 line-clamp-1 text-[11.5px] text-white/40">{discipline.description}</p>
        </div>

        <div className={compact ? "relative z-10 mt-4" : "relative z-10 mt-6"}>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-white/70">Progress</span>
            <span className="text-[11px] tabular-nums text-white/70">{progress.pct}%</span>
          </div>
          <Progress value={progress.pct} color={discipline.color} height={5} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate text-[10.5px] text-white/35">
              {isMoment
                ? progress.met
                  ? "Logged today"
                  : "Not logged yet"
                : `${formatAmount(progress.current, progress.unit)} of ${formatAmount(progress.target, progress.unit)}${progress.period === "weekly" ? " this week" : ""}`}
            </span>
            {progress.met ? (
              <Pill tone="success" className="shrink-0">
                <Check size={10} /> Met
              </Pill>
            ) : null}
          </div>
        </div>

        <div className="relative z-10 mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="truncate text-[10px] text-white/25">{progress.targetLabel}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-[10.5px] font-medium text-white/70 transition-colors group-hover:bg-white/[0.11] group-hover:text-white">
            Open <ArrowUpRight size={11} />
          </span>
        </div>
      </GlowCard>
    </button>
  );
}
