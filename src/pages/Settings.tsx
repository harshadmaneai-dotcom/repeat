import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Cloud, CloudOff, Download, FileJson, FileSpreadsheet, ListFilter, LogOut, RefreshCw, ShieldCheck, Upload, UserRound } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db";
import { downloadBackup, downloadCsv, importBackup } from "../lib/backup";
import { formatDateTime, formatShortDate } from "../lib/date";
import { platformLabel } from "../lib/platform";
import { setSetting, updateDiscipline } from "../lib/repo";
import { withoutSleepCompanion } from "../lib/nav";
import { normalizeQuickLog, visibleQuickLogDisciplines } from "../lib/quickLog";
import { targetForDate } from "../lib/stats";
import { checkForUpdates, getCurrentVersion, runUpdate } from "../lib/updates";
import { useSession } from "../lib/auth";
import { lastSyncedAt, syncNow } from "../lib/sync";
import { lastHeartbeatAt } from "../lib/heartbeat";
import type { Discipline, TargetPeriod } from "../lib/types";
import type { UpdateCheck } from "../lib/updates";
import { PageHeader, Pill } from "../components/ui/misc";
import { Card, SectionHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ErrorText, Field, Input, Select } from "../components/ui/field";
import { CustomizeQuickLogSheet } from "../components/settings/CustomizeQuickLogSheet";
import { cn } from "../lib/utils";

type Draft = { amount: string; period: TargetPeriod; countSessions: boolean };
type ImportMode = "merge" | "replace";

/** Timer and duration disciplines can target a number of sessions instead of minutes. */
function supportsSessionTarget(discipline: Discipline): boolean {
  return discipline.tracking === "timer" || discipline.tracking === "duration";
}

export function SettingsPage() {
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const backupSetting = useLiveQuery(() => db.settings.get("lastBackupAt"), [], undefined);
  const quickLogSetting = useLiveQuery(() => db.settings.get("quickLog"), [], undefined);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(__APP_VERSION__);
  const [update, setUpdate] = useState<UpdateCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [heartbeatAt, setHeartbeatAt] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const session = useSession();

  const weekStart = weekSetting?.value === "sunday" ? "sunday" : "monday";
  const lastBackup = typeof backupSetting?.value === "string" ? backupSetting.value : null;
  const enabled = withoutSleepCompanion(
    disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt)
  );
  const quickLogPrefs = normalizeQuickLog(quickLogSetting?.value);
  const quickLogVisible = visibleQuickLogDisciplines(disciplines, quickLogPrefs);

  useEffect(() => {
    void getCurrentVersion().then(setVersion).catch(() => setVersion(__APP_VERSION__));
  }, []);

  useEffect(() => {
    void lastSyncedAt().then(setSyncedAt);
    void lastHeartbeatAt().then(setHeartbeatAt);
    const timer = window.setInterval(() => {
      void lastHeartbeatAt().then(setHeartbeatAt);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const runSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const result = await syncNow();
      setSyncedAt(result.at);
      setSyncMessage(
        `Synced: ${result.pushed} uploaded, ${result.pulled} updated, ${result.deleted} removed.`
      );
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : "Sync failed. Try again when you are online.");
    } finally {
      setSyncing(false);
    }
  };

  const draftFor = (discipline: Discipline): Draft => {
    const saved = drafts[discipline.id];
    if (saved) return saved;
    const target = targetForDate(discipline, "9999-12-31");
    return { amount: String(target.amount), period: target.period, countSessions: Boolean(target.countSessions) };
  };

  const changeDraft = (discipline: Discipline, patch: Partial<Draft>) => {
    setDrafts((current) => ({ ...current, [discipline.id]: { ...draftFor(discipline), ...patch } }));
    setSavedId(null);
  };

  const saveTarget = async (discipline: Discipline) => {
    setError(null);
    const draft = draftFor(discipline);
    try {
      const target = targetForDate(discipline, "9999-12-31");
      await updateDiscipline(discipline.id, {
        name: discipline.name,
        description: discipline.description,
        icon: discipline.icon,
        color: discipline.color,
        tracking: discipline.tracking,
        unit: discipline.unit,
        amount: Number(draft.amount),
        period: draft.period,
        daysPerWeek: target.daysPerWeek,
        countSessions: supportsSessionTarget(discipline) ? draft.countSessions : false
      });
      setSavedId(discipline.id);
      setDrafts((current) => {
        const next = { ...current };
        delete next[discipline.id];
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That target could not be saved.");
    }
  };

  const changeWeekStart = async (value: "monday" | "sunday") => {
    try {
      await setSetting("weekStart", value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That preference could not be saved.");
    }
  };

  const checkUpdates = async () => {
    setChecking(true);
    setInstallMessage(null);
    try {
      setUpdate(await checkForUpdates());
    } finally {
      setChecking(false);
    }
  };

  const install = async () => {
    if (!update?.download) return;
    const result = await runUpdate(update.download);
    setInstallMessage(result.message);
  };

  const runImport = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setImportMessage("Choose a Kivo backup file first.");
      return;
    }
    if (importMode === "replace" && !window.confirm("Replace all local data with this backup? This cannot be undone.")) return;
    setImporting(true);
    setImportMessage(null);
    try {
      const result = await importBackup(file, importMode);
      setImportMessage(`Imported ${result.activities} activities and ${result.disciplines} disciplines.`);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setImportMessage(err instanceof Error ? err.message : "That backup could not be imported.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Make it yours"
        title="Settings"
        description="Targets, data and updates. Your history is stored on this device first. Sign in to sync it to your account."
        action={<Pill tone="success"><ShieldCheck size={10} /> Local-first</Pill>}
      />

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Targets"
          description="Changes take effect today. Past days stay scored against the target that was active then, so history never silently changes."
        />
        <div className="mt-3 space-y-2">
          {enabled.map((discipline) => {
            const draft = draftFor(discipline);
            return (
              <div key={discipline.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
                <div className="min-w-0 flex-1 basis-[9rem]">
                  <p className="break-words text-[12.5px] font-medium leading-snug text-white/80">{discipline.name}</p>
                  <p className="text-[10px] leading-snug text-white/30">
                    {discipline.tracking === "moment"
                      ? "One per day"
                      : draft.countSessions && supportsSessionTarget(discipline)
                        ? "Target in sessions"
                        : `Target in ${discipline.unit}`}
                  </p>
                </div>
                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-1">
                  <div className="min-w-0 flex-1 basis-[5.5rem]">
                    <Input
                      type="number"
                      min="0"
                      inputMode="decimal"
                      aria-label={`${discipline.name} target amount`}
                      className="py-1.5 text-[12px]"
                      value={draft.amount}
                      onChange={(event) => changeDraft(discipline, { amount: event.target.value })}
                    />
                  </div>
                  <div className="min-w-0 flex-1 basis-[7rem]">
                    <Select
                      aria-label={`${discipline.name} target period`}
                      className="w-full py-1.5 text-[12px]"
                      value={draft.period}
                      onChange={(event) => changeDraft(discipline, { period: event.target.value as TargetPeriod })}
                    >
                      <option value="daily">per day</option>
                      <option value="weekly">per week</option>
                    </Select>
                  </div>
                  {supportsSessionTarget(discipline) ? (
                    <div className="min-w-0 flex-1 basis-[7.5rem]">
                      <Select
                        aria-label={`${discipline.name} target type`}
                        className="w-full py-1.5 text-[12px]"
                        value={draft.countSessions ? "sessions" : "quantity"}
                        onChange={(event) => {
                          const sessions = event.target.value === "sessions";
                          changeDraft(discipline, {
                            countSessions: sessions,
                            amount: sessions && !draft.countSessions ? "1" : draft.amount
                          });
                        }}
                      >
                        <option value="quantity">Amount ({discipline.unit})</option>
                        <option value="sessions">Sessions</option>
                      </Select>
                    </div>
                  ) : null}
                  <Button size="sm" className="shrink-0" variant={savedId === discipline.id ? "secondary" : "outline"} onClick={() => void saveTarget(discipline)}>
                    {savedId === discipline.id ? "Saved" : "Save"}
                  </Button>
                </div>
              </div>
            );
          })}
          {!enabled.length ? <p className="text-[12px] text-white/35">Enable a discipline to set its target.</p> : null}
        </div>
        <ErrorText>{error}</ErrorText>
      </Card>

      <Card className="p-4 sm:p-5">
        <SectionHeader title="Preferences" description="How weeks and summaries are grouped." />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Week starts on" hint="Weekly targets and streak weeks follow this setting.">
            <Select value={weekStart} onChange={(event) => void changeWeekStart(event.target.value === "sunday" ? "sunday" : "monday")}>
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
            </Select>
          </Field>
          <Field label="Water cup sizes" hint="Change the one-tap buttons on the Water page.">
            <Link
              to="/water"
              className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-left text-[12px] leading-snug text-white/60 transition-colors hover:border-white/[0.14] hover:text-white"
            >
              <span className="min-w-0">Open the Water page</span> <ArrowUpRight size={13} className="shrink-0" />
            </Link>
          </Field>
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Quick Log"
          description="Choose which shortcuts appear in Daily Targets and Just Track, move them between groups, and arrange their order. Just Track entries stay out of daily goal totals."
          action={<Pill><ListFilter size={10} /> {quickLogVisible.length} shown</Pill>}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
          <p className="min-w-0 flex-1 basis-[12rem] text-[11.5px] leading-5 text-white/40">
            Moving or hiding a shortcut only changes Quick Log. Your discipline, targets and logs stay unchanged.
          </p>
          <Button size="sm" variant="secondary" onClick={() => setQuickLogOpen(true)}>
            <ListFilter size={13} /> Customize Quick Log
          </Button>
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Account"
          description="Each account keeps its own history on this device and in the cloud. Signing in on another device brings it across."
          action={
            <Pill tone={session.email ? "success" : undefined}>
              {session.email ? <Cloud size={10} /> : <CloudOff size={10} />}
              {session.email ? "Synced" : session.guest ? "Offline" : "Local"}
            </Pill>
          }
        />
        <div className="mt-3 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
          {session.email ? (
            <>
              <div className="flex items-start gap-2">
                <UserRound size={14} className="mt-0.5 shrink-0 text-white/40" />
                <p className="min-w-0 break-words text-[12.5px] font-medium leading-snug text-white/80">{session.email}</p>
              </div>
              <p className="mt-1 text-[10.5px] text-white/30">
                {syncedAt ? `Last synced ${formatDateTime(syncedAt)}` : "Not synced yet on this device."}
              </p>
              <p className="mt-0.5 text-[10px] text-white/25">
                {heartbeatAt
                  ? `Backend kept awake · last ping ${new Date(heartbeatAt).toLocaleTimeString()}`
                  : "Backend heartbeat every 4 minutes while Kivo is open."}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void runSync()} disabled={syncing}>
                  <RefreshCw size={13} className={cn(syncing && "animate-spin")} /> {syncing ? "Syncing…" : "Sync now"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => void session.signOut()}>
                  <LogOut size={13} /> Sign out
                </Button>
              </div>
              {syncMessage ? <p className="mt-2 text-[11px] text-white/45">{syncMessage}</p> : null}
            </>
          ) : (
            <>
              <p className="text-[12px] leading-5 text-white/50">
                {session.guest
                  ? "You are tracking on this device only. Sign in to keep your history in the cloud and open it on another phone or browser."
                  : "Cloud accounts are not configured in this build, so everything stays on this device."}
              </p>
              {session.cloudEnabled ? (
                <Button size="sm" className="mt-2" onClick={session.openSignIn}>
                  <Cloud size={13} /> Sign in or create an account
                </Button>
              ) : null}
            </>
          )}
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <SectionHeader title="Your data" description="Export a full JSON backup or a CSV of every activity. Imports are validated before anything is written." />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void downloadBackup()}>
            <FileJson size={14} /> Export backup
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void downloadCsv()}>
            <FileSpreadsheet size={14} /> Export CSV
          </Button>
        </div>
        <p className="mt-2 text-[10.5px] text-white/25">
          {lastBackup ? `Last backup exported ${formatShortDate(lastBackup.slice(0, 10))}` : "No backup exported yet."} · Updates never clear your data.
        </p>

        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
          <p className="text-[12px] font-medium text-white/70">Restore from backup</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Backup file" className="w-full min-w-0 max-w-full text-[11px] text-white/45 file:mr-2 file:max-w-full file:rounded-lg file:border-0 file:bg-white/[0.08] file:px-2.5 file:py-1.5 file:text-[11px] file:text-white/70 sm:w-auto sm:flex-1" />
            <Select aria-label="Import mode" className="w-full py-1.5 text-[12px] sm:w-[9.5rem]" value={importMode} onChange={(event) => setImportMode(event.target.value === "replace" ? "replace" : "merge")}>
              <option value="merge">Merge</option>
              <option value="replace">Replace all</option>
            </Select>
            <Button size="sm" variant="outline" onClick={() => void runImport()} disabled={importing}>
              <Upload size={13} /> {importing ? "Importing…" : "Import"}
            </Button>
          </div>
          {importMessage ? <p className={cn("mt-2 text-[11px]", importMessage.startsWith("Imported") ? "text-[#6df3d2]" : "text-[#ff9d82]")}>{importMessage}</p> : null}
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Updates"
          description="Kivo checks a signed release manifest. Your database is never removed during an update."
          action={<Pill>{platformLabel()}</Pill>}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void checkUpdates()} disabled={checking}>
            <RefreshCw size={13} className={cn(checking && "animate-spin")} /> {checking ? "Checking…" : "Check for updates"}
          </Button>
          <span className="min-w-0 break-words text-[11px] leading-snug text-white/35">Installed version {version}</span>
        </div>
        {update ? (
          <div className="mt-3 rounded-2xl border border-white/[0.06] bg-black/10 p-3 text-[12px] leading-5">
            {update.error ? (
              <p className="text-[#ff9d82]">{update.error}</p>
            ) : update.available ? (
              <>
                <p className="text-white/80">Version {update.latestVersion} is available.</p>
                {update.notes.length ? (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-white/45">
                    {update.notes.map((note) => <li key={note}>{note}</li>)}
                  </ul>
                ) : null}
                {update.download ? (
                  <Button size="sm" className="mt-2" onClick={() => void install()}>
                    <Download size={13} /> Download & install
                  </Button>
                ) : (
                  <p className="mt-1 text-[11px] text-white/35">Reloading the page applies browser updates.</p>
                )}
              </>
            ) : (
              <p className="text-[#6df3d2]">You are on the latest version.</p>
            )}
            {installMessage ? <p className="mt-2 text-[11px] text-white/50">{installMessage}</p> : null}
          </div>
        ) : null}
      </Card>

      <Card className="p-4 sm:p-5">
        <SectionHeader title="About Kivo" description="Consistency beats intensity. Don't chase perfect days — build repeatable ones." />
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Pill>v{version}</Pill>
          <Pill>Offline-first</Pill>
          <Pill>{session.email ? "Account sync" : "No account"}</Pill>
          <Pill>IndexedDB</Pill>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-white/30">
          Kivo stores everything locally in your browser or app profile. Export a backup before switching devices or clearing site data.
        </p>
      </Card>

      <CustomizeQuickLogSheet
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        disciplines={disciplines}
        prefs={quickLogPrefs}
      />
    </div>
  );
}
