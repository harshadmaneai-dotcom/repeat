import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, ChevronDown, Flame, Folder } from "lucide-react";
import { db } from "../lib/db";
import { formatDate, formatShortDate, fromDateKey, lastNDays, todayKey, weekdayLong, weekdayShort } from "../lib/date";
import { disciplinePath, withoutSleepCompanion } from "../lib/nav";
import { dailyTargetDisciplines, isJustTrackDiscipline, normalizeQuickLog } from "../lib/quickLog";
import { savedScroll } from "../lib/scrollMemory";
import { generalStats, groupByDate, isQuitDiscipline, progressForDate, quitStats } from "../lib/stats";
import { activityStreak } from "../lib/stats";
import type { Activity, Discipline, DisciplineFolder } from "../lib/types";
import { DisciplineCard } from "../components/tracker/DisciplineCard";
import { QuickLog, trackedSummary } from "../components/tracker/QuickLog";
import { Notes } from "../components/tracker/Notes";
import { DayTimeline } from "../components/tracker/DayTimeline";
import { ActivityEditorSheet } from "../components/tracker/ActivityEditorSheet";
import { PageHeader } from "../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../components/ui/card";
import { cn } from "../lib/utils";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning.";
  if (hour < 17) return "Good afternoon.";
  return "Good evening.";
}

interface TodayFolderSection {
  id: string;
  name: string;
  disciplines: Discipline[];
}

/** Groups enabled disciplines by folder, with unknown and missing folders in Unfiled. */
export function groupTodayByFolder(disciplines: Discipline[], folders: DisciplineFolder[]): TodayFolderSection[] {
  const folderIds = new Set(folders.map((folder) => folder.id));
  const sections: TodayFolderSection[] = folders.map((folder) => ({
    id: folder.id,
    name: folder.name,
    disciplines: disciplines.filter((discipline) => discipline.folderId === folder.id)
  }));
  const unfiled = disciplines.filter((discipline) => !discipline.folderId || !folderIds.has(discipline.folderId));
  if (unfiled.length) sections.push({ id: "unfiled", name: "Unfiled", disciplines: unfiled });
  return sections.filter((section) => section.disciplines.length > 0);
}

export function TodayPage() {
  const navigate = useNavigate();
  const today = todayKey();
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const folders = useLiveQuery(() => db.disciplineFolders.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const quickLogSetting = useLiveQuery(() => db.settings.get("quickLog"), [], undefined);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const enabled = withoutSleepCompanion(
    disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt)
  );
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => new Map(disciplines.map((item) => [item.id, item])), [disciplines]);
  const booksById = useMemo(() => new Map(books.map((item) => [item.id, item])), [books]);
  const todayActivities = grouped.get(today) ?? [];
  const last7 = lastNDays(7);
  const quickLogPrefs = normalizeQuickLog(quickLogSetting?.value);
  const dailyTargets = dailyTargetDisciplines(enabled, quickLogPrefs);
  const general = generalStats(dailyTargets, grouped, activities, last7[0]!, today, today, weekStartsOn);
  const dailyStreak = activityStreak(grouped, today);
  const activeToday = dailyTargets.filter((discipline) => progressForDate(discipline, grouped, today, weekStartsOn).met).length;
  const dateLabel = `${weekdayLong(today)} · ${formatDate(today)}`;
  const folderSections = useMemo(() => groupTodayByFolder(enabled, folders), [enabled, folders]);

  // Return to the same Today position after opening a discipline from Quick Log.
  useEffect(() => {
    const saved = savedScroll("/");
    if (!saved) return;
    let cancelled = false;
    const restore = () => {
      if (!cancelled && window.scrollY < 2) window.scrollTo(0, saved);
    };
    const frame = window.requestAnimationFrame(restore);
    const timer = window.setTimeout(restore, 180);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);

  const toggleFolder = (id: string) => {
    setExpandedFolders((current) => ({ ...current, [id]: !current[id] }));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={dateLabel}
        title={greetingForHour(new Date().getHours())}
        description="Don't chase perfect days. Build repeatable ones."
        action={
          <Link to="/calendar" className="pressable hidden items-center gap-1 rounded-full border border-white/[0.08] px-3 py-1.5 text-[11px] text-white/50 transition-colors hover:text-white sm:inline-flex">
            Calendar <ArrowRight size={12} />
          </Link>
        }
      />

      <GlowCard color="#7a2ff2" className="p-4 sm:p-5">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0 flex-1 basis-[11rem]">
            <p className="flex items-center gap-1.5 text-[11px] text-white/45">
              <Flame size={11} className="shrink-0 text-[#b98cff]" /> Current streak
            </p>
            <p className="mt-1.5 break-words text-[32px] font-semibold leading-tight tracking-[-0.03em] text-white">
              {dailyStreak} <span className="text-[15px] font-medium text-white/40">{dailyStreak === 1 ? "day" : "days"}</span>
            </p>
            <p className="mt-2 max-w-[15rem] text-[12px] leading-5 text-white/40">
              {dailyStreak > 0 ? "One ordinary action kept today's chain alive." : "Log one small action to start the chain."}
            </p>
          </div>

          <div className="min-w-0 flex-1 basis-[11rem]">
            <div className="flex items-end justify-between gap-1.5">
              {last7.map((key, index) => {
                const count = (grouped.get(key) ?? []).length;
                const isToday = key === today;
                return (
                  <div key={key} className="flex flex-1 flex-col items-center gap-1.5">
                    <div
                      className={cn(
                        "w-full rounded-full transition-colors animate-bar-grow",
                        count > 0 ? "bg-[#7a2ff2]" : "bg-white/[0.08]",
                        isToday && "ring-2 ring-[#7a2ff2]/30 ring-offset-2 ring-offset-[#1b1b1e]"
                      )}
                      style={{
                        height: `${Math.min(34, 10 + count * 5)}px`,
                        opacity: count > 0 ? 1 : 0.7,
                        animationDelay: `${index * 45}ms`
                      }}
                      title={`${formatShortDate(key)} · ${count} ${count === 1 ? "entry" : "entries"}`}
                    />
                    <span className={cn("whitespace-nowrap text-[9px]", isToday ? "text-white/70" : "text-white/30")}>
                      {weekdayShort(key)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="stat-grid relative z-10 mt-5 border-t border-white/[0.07] pt-4">
          <div>
            <p className="text-[10px] text-white/35">Targets met today</p>
            <p className="mt-0.5 text-[16px] font-semibold text-white">{activeToday}<span className="text-[11px] font-normal text-white/35"> / {dailyTargets.length}</span></p>
          </div>
          <div>
            <p className="text-[10px] text-white/35">7-day consistency</p>
            <p className="mt-0.5 text-[16px] font-semibold text-white">{general.consistencyPct}%</p>
          </div>
          <div>
            <p className="text-[10px] text-white/35">Active days</p>
            <p className="mt-0.5 text-[16px] font-semibold text-white">{general.activeDays}<span className="text-[11px] font-normal text-white/35"> / 7</span></p>
          </div>
        </div>
      </GlowCard>

      <QuickLog disciplines={enabled} />

      <Notes />

      <section>
        <SectionHeader title="Today's disciplines" description="Open a folder to see its disciplines and log. Any log can be set to an earlier day." className="mb-3" />
        {folderSections.length ? (
          <div className="space-y-2.5">
            {folderSections.map((section) => {
              const open = Boolean(expandedFolders[section.id]);
              const bodyId = `today-folder-${section.id}`;
              const metCount = section.disciplines.filter(
                (discipline) =>
                  !isJustTrackDiscipline(quickLogPrefs, discipline.id) &&
                  progressForDate(discipline, grouped, today, weekStartsOn).met
              ).length;
              return (
                <Card key={section.id} className="overflow-hidden p-0">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={bodyId}
                    onClick={() => toggleFolder(section.id)}
                    className="pressable flex w-full items-center gap-3 px-4 py-3.5 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-white/45">
                      <Folder size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[14px] font-semibold leading-snug text-white/90">{section.name}</span>
                      <span className="mt-0.5 block text-[10.5px] leading-snug text-white/35">
                        {section.disciplines.length} {section.disciplines.length === 1 ? "discipline" : "disciplines"} ·{" "}
                        {section.disciplines.every((discipline) => isJustTrackDiscipline(quickLogPrefs, discipline.id))
                          ? "Just Track"
                          : `${metCount} met today`}
                      </span>
                    </span>
                    <ChevronDown
                      size={16}
                      className={cn("shrink-0 text-white/40 transition-transform duration-200 ease-[var(--ease-soft)]", open && "rotate-180")}
                    />
                  </button>
                  {open ? (
                    <div id={bodyId} className="grid gap-3 border-t border-white/[0.06] p-3 sm:grid-cols-2 xl:grid-cols-3">
                      {section.disciplines.map((discipline) => {
                        const justTrack = isJustTrackDiscipline(quickLogPrefs, discipline.id);
                        const todayEntries = todayActivities.filter((entry) => entry.disciplineId === discipline.id);
                        return (
                          <div key={discipline.id} className="h-full">
                            <DisciplineCard
                              discipline={discipline}
                              progress={progressForDate(discipline, grouped, today, weekStartsOn)}
                              quit={isQuitDiscipline(discipline) ? quitStats(discipline, grouped, today) : undefined}
                              justTrack={justTrack}
                              justTrackSummary={justTrack ? trackedSummary(discipline, todayEntries) : undefined}
                              dateLabel={formatShortDate(today)}
                              onOpen={() => navigate(disciplinePath(discipline.id))}
                              compact
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="border-dashed px-4 py-6 text-center">
            <p className="text-[12px] leading-5 text-white/40">No active disciplines yet. Turn one on in Disciplines to see it here.</p>
          </Card>
        )}
      </section>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Today's timeline"
          description={todayActivities.length ? `${todayActivities.length} ${todayActivities.length === 1 ? "entry" : "entries"} in order.` : "Your day will appear here."}
          action={
            <Link to="/calendar" className="pressable inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] text-white/35 hover:text-white">
              Full view <ArrowRight size={11} />
            </Link>
          }
        />
        <div className="mt-3 min-w-0">
          <DayTimeline
            activities={todayActivities}
            disciplinesById={disciplinesById}
            booksById={booksById}
            onSelect={setEditing}
            emptyLabel="No activity yet today. Use Quick log above to start."
          />
        </div>
      </Card>

      <ActivityEditorSheet
        activity={editing}
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        disciplinesById={disciplinesById}
        booksById={booksById}
      />
    </div>
  );
}
