import { ArrowUpRight, Check } from "lucide-react";
import type { Discipline } from "../../lib/types";
import type { ProgressSummary, QuitStats } from "../../lib/stats";
import { formatAmount, isQuitDiscipline, quitHabitName, quitRunLabel } from "../../lib/stats";
import { Card } from "../ui/card";
import { Progress } from "../ui/progress";
import { DisciplineIcon } from "../ui/discipline-icon";
import { Pill } from "../ui/misc";

function amountLine(progress: ProgressSummary, isMoment: boolean, quit: QuitStats | undefined, habit: string) {
  if (quit) {
    if (quit.todayStatus === "logged") {
      return quit.bestStreak > 0 ? `Logged today · previous best ${quitRunLabel(quit.bestStreak, habit)}` : "Logged today";
    }
    return `${quitRunLabel(quit.streak, habit)} · in progress today`;
  }
  if (isMoment) return progress.met ? "Logged today" : "Not logged yet";
  return `${formatAmount(progress.current, progress.unit)} of ${formatAmount(progress.target, progress.unit)}${
    progress.period === "weekly" ? " this week" : ""
  }`;
}

export function DisciplineCard({
  discipline,
  progress,
  quit,
  justTrack = false,
  justTrackSummary,
  dateLabel,
  onOpen,
  compact = false
}: {
  discipline: Discipline;
  progress: ProgressSummary;
  quit?: QuitStats;
  /** Just Track items show what was logged, never a missed target. */
  justTrack?: boolean;
  justTrackSummary?: string;
  dateLabel: string;
  onOpen: () => void;
  compact?: boolean;
}) {
  const isMoment = discipline.tracking === "moment";
  const habit = isQuitDiscipline(discipline) ? quitHabitName(discipline) : "";
  const pct = quit ? quit.cleanPct : progress.pct;
  if (justTrack) {
    return (
      <button type="button" onClick={onOpen} className="pressable group block h-full w-full text-left">
        <Card className="flex h-full flex-col p-4 transition-[transform,background-color,border-color] duration-200 ease-[var(--ease-soft)] group-hover:border-white/[0.12] group-hover:bg-[#1c1c20] lg:group-hover:-translate-y-0.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-[10rem]">
              <h3 className="break-words text-[16px] font-semibold leading-snug tracking-[-0.01em] text-white">{discipline.name}</h3>
              <p className="mt-0.5 break-words text-[11.5px] leading-snug text-white/40">{discipline.description}</p>
            </div>
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-black/20"
              style={{ color: discipline.color }}
            >
              <DisciplineIcon name={discipline.icon} size={14} />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words text-[10.5px] leading-snug text-white/40">
              {justTrackSummary ?? "No entries today"}
            </span>
            <Pill tone="neutral" className="shrink-0">Just Track</Pill>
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

  // Compact: the Today list. One name, one line of detail, one bar. Nothing repeats.
  if (compact) {
    return (
      <button type="button" onClick={onOpen} className="pressable group block h-full w-full text-left">
        <Card className="flex h-full flex-col p-4 transition-[transform,background-color,border-color] duration-200 ease-[var(--ease-soft)] group-hover:border-white/[0.12] group-hover:bg-[#1c1c20] lg:group-hover:-translate-y-0.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-[10rem]">
              <h3 className="break-words text-[16px] font-semibold leading-snug tracking-[-0.01em] text-white">{discipline.name}</h3>
              <p className="mt-0.5 break-words text-[11.5px] leading-snug text-white/40">{discipline.description}</p>
            </div>
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-black/20"
              style={{ color: discipline.color }}
            >
              <DisciplineIcon name={discipline.icon} size={14} />
            </span>
          </div>

          <div className="mt-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="min-w-0 break-words text-[10.5px] leading-snug text-white/40">{amountLine(progress, isMoment, quit, habit)}</span>
              {quit ? (
                <Pill tone={quit.todayStatus === "logged" ? "warning" : "neutral"} className="shrink-0">
                  {quit.todayStatus === "logged" ? "Logged today" : "In progress"}
                </Pill>
              ) : progress.met ? (
                <Pill tone="success" className="shrink-0">
                  <Check size={10} /> Met
                </Pill>
              ) : (
                <span className="shrink-0 text-[10.5px] tabular-nums text-white/40">{progress.pct}%</span>
              )}
            </div>
            <Progress value={pct} color={discipline.color} height={4} />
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
    <button type="button" onClick={onOpen} className="pressable group block h-full w-full text-left">
      <Card className="flex h-full flex-col p-5 transition-[transform,background-color,border-color] duration-200 ease-[var(--ease-soft)] group-hover:border-white/[0.12] group-hover:bg-[#1c1c20] lg:group-hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-[10.5px] leading-snug text-white/40">{dateLabel}</span>
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.06] bg-black/20"
            style={{ color: discipline.color }}
          >
            <DisciplineIcon name={discipline.icon} size={14} />
          </span>
        </div>

        <div className="mt-5 text-center">
          <h3 className="break-words text-[18px] font-semibold leading-snug tracking-[-0.01em] text-white">{discipline.name}</h3>
          <p className="mt-0.5 break-words text-[11.5px] leading-snug text-white/40">{discipline.description}</p>
        </div>

        <div className="mt-6">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-white/70">{quit ? "Clean days" : "Progress"}</span>
            <span className="text-[11px] tabular-nums text-white/60">{pct}%</span>
          </div>
          <Progress value={pct} color={discipline.color} height={5} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words text-[10.5px] leading-snug text-white/35">{amountLine(progress, isMoment, quit, habit)}</span>
            {quit ? (
              <Pill tone={quit.todayStatus === "logged" ? "warning" : "neutral"} className="shrink-0">
                {quit.todayStatus === "logged" ? "Logged today" : "In progress"}
              </Pill>
            ) : progress.met ? (
              <Pill tone="success" className="shrink-0">
                <Check size={10} /> Met
              </Pill>
            ) : null}
          </div>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
          <span className="min-w-0 break-words text-[10px] leading-snug text-white/25">
            {quit ? "Clean days count automatically" : progress.targetLabel}
          </span>
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/40 transition-colors group-hover:text-white/75">
            Open <ArrowUpRight size={11} />
          </span>
        </div>
      </Card>
    </button>
  );
}
