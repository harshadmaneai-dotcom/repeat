import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Settings2 } from "lucide-react";
import { db } from "../../lib/db";
import { formatMinutes, formatTime, todayKey } from "../../lib/date";
import { disciplinePath } from "../../lib/nav";
import {
  normalizeQuickLog,
  visibleQuickLogGroups
} from "../../lib/quickLog";
import { formatAmount, groupByDate, progressForDate, sumMeasure } from "../../lib/stats";
import type { Activity, Discipline, QuickLogGroup } from "../../lib/types";
import { Card, SectionHeader } from "../ui/card";
import { DisciplineIcon } from "../ui/discipline-icon";
import { CustomizeQuickLogSheet } from "../settings/CustomizeQuickLogSheet";
import { cn } from "../../lib/utils";

export function trackedSummary(discipline: Discipline, entries: Activity[]): string {
  if (!entries.length) return "No entries today";
  if (discipline.tracking === "numeric" || discipline.tracking === "custom") {
    return `${formatAmount(sumMeasure(entries), discipline.unit)} recorded`;
  }
  if (discipline.tracking === "timer" || discipline.tracking === "duration") {
    const count = entries.length;
    return `${formatAmount(sumMeasure(entries), "min")} · ${count} ${count === 1 ? "session" : "sessions"}`;
  }
  const durations = entries.reduce((sum, entry) => sum + (entry.durationSec ?? 0), 0);
  if (discipline.id === "sleep" && durations > 0) return `${formatMinutes(durations / 60)} recorded`;
  const last = entries[entries.length - 1]!;
  return `${entries.length} ${entries.length === 1 ? "entry" : "entries"} · ${formatTime(last.occurredAt)}`;
}

const GROUP_COPY: Record<QuickLogGroup, { title: string; description: string }> = {
  daily: {
    title: "Daily Targets",
    description: "Complete these every day or hit their goal."
  },
  track: {
    title: "Just Track",
    description: "Record what happened. No target, no missed days."
  }
};

export function QuickLog({ disciplines }: { disciplines: Discipline[] }) {
  const today = todayKey();
  const stored = useLiveQuery(() => db.settings.get("quickLog"), [], undefined);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const todayActivities = useLiveQuery(
    () => db.activities.where("localDate").equals(today).toArray(),
    [today],
    [] as Activity[]
  );
  const prefs = normalizeQuickLog(stored?.value);
  const groups = visibleQuickLogGroups(disciplines, prefs);
  const grouped = useMemo(() => groupByDate(todayActivities), [todayActivities]);
  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const totalShortcuts = groups.daily.length + groups.track.length;

  const renderGroup = (group: QuickLogGroup) => {
    const items = groups[group];
    return (
      <div key={group} className="mt-4 first:mt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <h3 className="text-[12px] font-semibold tracking-[-0.01em] text-white/75">{GROUP_COPY[group].title}</h3>
          <p className="text-[10px] leading-snug text-white/30">{GROUP_COPY[group].description}</p>
        </div>
        {items.length ? (
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((discipline) => {
              const entries = (grouped.get(today) ?? []).filter((entry) => entry.disciplineId === discipline.id);
              const progress = progressForDate(discipline, grouped, today, weekStartsOn);
              const isMoment = discipline.tracking === "moment";
              const summary =
                group === "track"
                  ? trackedSummary(discipline, entries)
                  : isMoment
                    ? progress.met
                      ? "Logged today"
                      : "Not logged yet"
                    : `${formatAmount(progress.current, progress.unit)} / ${formatAmount(progress.target, progress.unit)}`;
              return (
                <Link
                  key={discipline.id}
                  to={`${disciplinePath(discipline.id)}?log=1`}
                  className="pressable group flex min-w-0 items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-2.5 py-3 transition-all hover:border-white/[0.14] hover:bg-white/[0.055]"
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}
                  >
                    <DisciplineIcon name={discipline.icon} size={14} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[11.5px] font-medium leading-snug text-white/80">
                      {discipline.name}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block break-words text-[9.5px] leading-snug",
                        group === "daily" && progress.met ? "text-[#6df3d2]" : "text-white/35"
                      )}
                    >
                      {summary}
                    </span>
                  </span>
                  {group === "daily" && progress.met ? (
                    <Check size={12} className="shrink-0 text-[#6df3d2]" />
                  ) : (
                    <ArrowUpRight size={12} className="shrink-0 text-white/20 transition-colors group-hover:text-white/55" />
                  )}
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 rounded-2xl border border-dashed border-white/[0.07] px-3 py-2.5 text-[11px] text-white/30">
            {group === "daily" ? "No Daily Targets shortcuts shown." : "No Just Track shortcuts shown."}
          </p>
        )}
      </div>
    );
  };

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Quick log"
        description="Open a discipline's logging form directly."
        action={
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="pressable inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] text-white/35 transition-colors hover:text-white"
          >
            Customize <Settings2 size={11} />
          </button>
        }
      />

      {renderGroup("daily")}
      {renderGroup("track")}

      {!totalShortcuts ? (
        <div className="mt-4 rounded-2xl border border-dashed border-white/[0.09] px-4 py-4 text-center">
          <p className="text-[12px] text-white/40">Quick Log has no shortcuts shown.</p>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="pressable mt-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-medium text-[#b98cff] hover:text-white"
          >
            Customize Quick Log <ArrowUpRight size={12} />
          </button>
        </div>
      ) : null}

      <CustomizeQuickLogSheet
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        disciplines={disciplines}
        prefs={prefs}
      />
    </Card>
  );
}
