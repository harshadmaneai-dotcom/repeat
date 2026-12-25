import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Folder, FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { db } from "../lib/db";
import {
  createDiscipline,
  createDisciplineFolder,
  deleteDiscipline,
  deleteDisciplineFolder,
  setDisciplineEnabled,
  setDisciplineFolder,
  updateDiscipline,
  updateDisciplineFolder
} from "../lib/repo";
import { disciplineMode, groupByDate, isQuitDiscipline, quitStartKey, targetForDate, targetLabel } from "../lib/stats";
import { formatDate, lastNDays, todayKey } from "../lib/date";
import { withoutSleepCompanion } from "../lib/nav";
import { isJustTrackDiscipline, normalizeQuickLog } from "../lib/quickLog";
import type { Discipline, DisciplineFolder, DisciplineMode, TargetPeriod, TrackingType } from "../lib/types";
import { PageHeader, Pill, SegmentedControl } from "../components/ui/misc";
import { Card, SectionHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ErrorText, Field, Input, Select, Textarea } from "../components/ui/field";
import { Sheet } from "../components/ui/sheet";
import { DisciplineIcon } from "../components/ui/discipline-icon";
import { IconPicker } from "../components/ui/icon-picker";
import { ThemeSelect } from "../components/ui/select-menu";
import { ActionMenu } from "../components/ui/action-menu";
import { useToast } from "../components/ui/toast";
import { DisciplineStatCard } from "../components/stats/DisciplineStatCard";
import {
  CUSTOM_UNIT_VALUE,
  TRACKING_TYPE_OPTIONS,
  UNIT_OPTIONS,
  defaultUnitFor,
  previewAmountText,
  previewValueFor,
  trackingLabel,
  unitIsSuggested,
  unitLabel
} from "../lib/trackingCatalog";
import { cn } from "../lib/utils";

const COLORS = ["#7a2ff2", "#2ee6b6", "#f2b544", "#f26f4a", "#4d8df7", "#a78bfa", "#f472b6", "#34d399", "#fb923c"];

const EMPTY_FORM = {
  name: "",
  description: "",
  icon: "sparkles",
  color: "#7a2ff2",
  folderId: "",
  mode: "build" as DisciplineMode,
  tracking: "numeric" as TrackingType,
  unit: "pages",
  amount: "1",
  period: "daily" as TargetPeriod,
  daysPerWeek: "",
  quitStart: "today" as "today" | "date",
  startedOn: "",
  pastClean: "yes" as "yes" | "no"
};

function FormPreview({
  mode,
  tracking,
  unit,
  name
}: {
  mode: DisciplineMode;
  tracking: TrackingType;
  unit: string;
  name: string;
}) {
  const amountText = previewAmountText(tracking, unit || "units");
  const sample = previewValueFor(unit);
  const habit = name.replace(/^quit\s+/i, "").trim() || "habit";
  const label = unitLabel(tracking, unit) || unit || "units";
  const previewField = (
    <div className="flex min-h-[2.4rem] items-center rounded-xl border border-white/[0.08] bg-[#202024] px-3 text-[12px] text-white/85">
      {tracking === "moment" ? "Today · 9:00 AM" : tracking === "timer" ? "10:00" : tracking === "duration" ? "20" : String(sample)}
    </div>
  );

  return (
    <div role="region" aria-label="Logging form preview" className="rounded-2xl border border-white/[0.07] bg-black/15 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-white/60">Logging form preview</p>
        <Pill>{mode === "quit" ? "Log only when it happens" : trackingLabel(tracking)}</Pill>
      </div>
      {mode === "quit" ? (
        <>
          <p className="mt-2 text-[11px] leading-4 text-white/35">See how logging {habit} looks. Nothing is saved here.</p>
          <div className="mt-2.5 grid gap-2.5">
            <div>
              <p className="mb-1 text-[10.5px] text-white/40">When did it happen</p>
              <div className="flex min-h-[2.4rem] items-center rounded-xl border border-white/[0.08] bg-[#202024] px-3 text-[12px] text-white/70">Today · 9:00 AM</div>
            </div>
            <div>
              <p className="mb-1 text-[10.5px] text-white/40">Note (optional)</p>
              <div className="flex min-h-[2.4rem] items-center rounded-xl border border-white/[0.08] bg-[#202024] px-3 text-[11.5px] text-white/30">What happened with {habit}?</div>
            </div>
            <div className="flex justify-end">
              <span className="rounded-xl bg-[#7a2ff2] px-3.5 py-2 text-[11.5px] font-medium text-white">Log {habit}</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-[11px] leading-4 text-white/35">An example of logging with these choices. Nothing is saved here.</p>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            {tracking === "numeric" || tracking === "custom" ? (
              <div>
                <p className="mb-1 text-[10.5px] text-white/40">Amount ({label})</p>
                {previewField}
              </div>
            ) : null}
            {tracking === "duration" ? (
              <div>
                <p className="mb-1 text-[10.5px] text-white/40">Duration (minutes)</p>
                {previewField}
              </div>
            ) : null}
            {tracking === "moment" || tracking === "event" || tracking === "timer" ? (
              <div>
                <p className="mb-1 text-[10.5px] text-white/40">{tracking === "moment" ? "When did it happen" : "When"}</p>
                {previewField}
              </div>
            ) : null}
            <div>
              <p className="mb-1 text-[10.5px] text-white/40">Note (optional)</p>
              <div className="flex min-h-[2.4rem] items-center rounded-xl border border-white/[0.08] bg-[#202024] px-3 text-[11.5px] text-white/30">
                {tracking === "event" ? "What happened?" : "Anything worth remembering"}
              </div>
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 text-[10.5px] leading-snug text-white/35">
              {tracking === "numeric" ? `This example logs ${amountText}.` : tracking === "duration" ? `This example logs ${amountText}.` : tracking === "timer" ? "Start, pause, then save the session." : tracking === "moment" ? "Saves the time you choose." : "Saves one entry."}
            </p>
            <span className="rounded-xl bg-[#7a2ff2] px-3.5 py-2 text-[11.5px] font-medium text-white">
              {tracking === "numeric"
                ? `Log ${amountText}`
                : tracking === "duration"
                  ? `Log ${amountText}`
                  : tracking === "timer"
                    ? "Start timer"
                    : tracking === "moment"
                      ? "Save this time"
                      : tracking === "event"
                        ? `Log ${name.trim() || "entry"}`
                        : "Save entry"}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export function DisciplinesPage() {
  const { folderId = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const disciplines = useLiveQuery(() => db.disciplines.orderBy("sortOrder").toArray(), [], []);
  const folders = useLiveQuery(() => db.disciplineFolders.orderBy("sortOrder").toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const books = useLiveQuery(() => db.books.toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const quickLogSetting = useLiveQuery(() => db.settings.get("quickLog"), [], undefined);
  const quickLogPrefs = normalizeQuickLog(quickLogSetting?.value);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [customUnit, setCustomUnit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [folderSheetOpen, setFolderSheetOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<DisciplineFolder | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState(false);
  const [moveId, setMoveId] = useState<string | null>(null);
  const [moveFolderId, setMoveFolderId] = useState("");
  const [moveNewFolderName, setMoveNewFolderName] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);
  const [moveSaving, setMoveSaving] = useState(false);

  const today = todayKey();
  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const selectedFolder = folderId ? folders.find((folder) => folder.id === folderId) ?? null : null;
  const folderMissing = Boolean(folderId) && folders.length > 0 && !selectedFolder;
  const allDisciplines = withoutSleepCompanion(disciplines);
  const inView = folderId ? allDisciplines.filter((discipline) => discipline.folderId === folderId) : allDisciplines;
  const activeInView = inView.filter((discipline) => discipline.enabled && !discipline.archivedAt);
  const recent = lastNDays(30);
  const from = recent[0]!;
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const booksCompleted = books.filter((book) => book.status === "completed").length;

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const activity of activities) map.set(activity.disciplineId, (map.get(activity.disciplineId) ?? 0) + 1);
    return map;
  }, [activities]);

  const editing = disciplines.find((discipline) => discipline.id === editingId) ?? null;
  const moving = disciplines.find((discipline) => discipline.id === moveId) ?? null;
  const deleting = disciplines.find((discipline) => discipline.id === deleteTargetId) ?? null;
  const deletingCount = deleting ? counts.get(deleting.id) ?? 0 : 0;

  // A pending folder delete belongs to one folder only.
  useEffect(() => {
    setConfirmDeleteFolder(false);
  }, [folderId]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, folderId: selectedFolder?.id ?? "", startedOn: todayKey() });
    setCustomUnit(false);
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (discipline: Discipline) => {
    const target = targetForDate(discipline, "9999-12-31");
    const quit = isQuitDiscipline(discipline);
    const startKey = quit ? quitStartKey(discipline) : todayKey();
    setEditingId(discipline.id);
    setForm({
      name: discipline.name,
      description: discipline.description,
      icon: discipline.icon,
      color: discipline.color,
      folderId: discipline.folderId ?? "",
      mode: disciplineMode(discipline),
      tracking: quit ? "numeric" : discipline.tracking,
      unit: quit ? "pages" : discipline.unit,
      amount: String(target.amount),
      period: target.period,
      daysPerWeek: target.daysPerWeek != null ? String(target.daysPerWeek) : "",
      quitStart: quit && startKey < todayKey() ? "date" : "today",
      startedOn: startKey,
      pastClean: "yes"
    });
    setCustomUnit(!quit && !unitIsSuggested(discipline.tracking, discipline.unit));
    setError(null);
    setFormOpen(true);
  };

  const changeTracking = (tracking: TrackingType) => {
    setForm((current) => ({ ...current, tracking, unit: defaultUnitFor(tracking) }));
    setCustomUnit(false);
  };

  const save = async () => {
    setError(null);
    try {
      if (form.mode === "build" && customUnit && !form.unit.trim()) {
        throw new Error("Enter a custom unit or choose one from the list.");
      }
      const quitting = form.mode === "quit";
      const today = todayKey();
      let startedOn: string | null = null;
      if (quitting) {
        if (form.quitStart === "today") {
          startedOn = today;
        } else {
          const picked = form.startedOn || today;
          if (picked > today) throw new Error("The start date cannot be in the future.");
          startedOn = picked < today && form.pastClean === "no" ? today : picked;
        }
      }
      const payload = {
        name: form.name,
        description: form.description,
        icon: form.icon,
        color: form.color,
        folderId: form.folderId || null,
        mode: editing ? undefined : form.mode,
        tracking: quitting ? ("event" as TrackingType) : form.tracking,
        unit: quitting ? "log" : form.unit,
        amount: quitting ? 1 : Number(form.amount),
        period: quitting ? ("daily" as TargetPeriod) : form.period,
        daysPerWeek: quitting ? null : form.daysPerWeek ? Number(form.daysPerWeek) : null,
        startedOn
      };
      if (editing) await updateDiscipline(editing.id, payload);
      else await createDiscipline(payload);
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that discipline.");
    }
  };

  const toggle = async (discipline: Discipline) => {
    try {
      const next = !discipline.enabled;
      await setDisciplineEnabled(discipline.id, next);
      if (discipline.id === "sleep") await setDisciplineEnabled("wake", next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that discipline.");
    }
  };

  const remove = async (discipline: Discipline) => {
    if (discipline.kind === "builtin") return;
    setDeleteError(null);
    try {
      await deleteDiscipline(discipline.id);
      setDeleteTargetId(null);
      toast(`Deleted ${discipline.name}`);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete that discipline.");
    }
  };

  const openNewFolder = () => {
    setEditingFolder(null);
    setFolderName("");
    setFolderError(null);
    setFolderSheetOpen(true);
  };

  const openRenameFolder = (folder: DisciplineFolder) => {
    setEditingFolder(folder);
    setFolderName(folder.name);
    setFolderError(null);
    setFolderSheetOpen(true);
  };

  const openMove = (discipline: Discipline) => {
    setMoveId(discipline.id);
    setMoveFolderId(discipline.folderId ?? "");
    setMoveNewFolderName("");
    setMoveError(null);
    setMoveSaving(false);
  };

  const saveMove = async () => {
    if (!moving || moveSaving) return;
    setMoveError(null);
    if (moveFolderId === "new" && !moveNewFolderName.trim()) {
      setMoveError("Enter a folder name.");
      return;
    }
    setMoveSaving(true);
    try {
      let targetId: string | null = moveFolderId && moveFolderId !== "new" ? moveFolderId : null;
      let targetName = folders.find((folder) => folder.id === targetId)?.name ?? "";
      if (moveFolderId === "new") {
        const created = await createDisciplineFolder(moveNewFolderName);
        targetId = created.id;
        targetName = created.name;
      }
      await setDisciplineFolder(moving.id, targetId);
      if (targetName) toast(`Moved ${moving.name} to ${targetName}`);
      else toast(`Removed ${moving.name} from its folder`);
      setMoveId(null);
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : "Could not move that discipline.");
    } finally {
      setMoveSaving(false);
    }
  };

  const saveFolder = async () => {
    setFolderError(null);
    try {
      if (editingFolder) {
        await updateDisciplineFolder(editingFolder.id, folderName);
        setFolderSheetOpen(false);
      } else {
        const folder = await createDisciplineFolder(folderName);
        setFolderSheetOpen(false);
        navigate(`/disciplines/folder/${folder.id}`);
      }
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : "Could not save that folder.");
    }
  };

  const removeFolder = async () => {
    if (!selectedFolder) return;
    if (!confirmDeleteFolder) {
      setConfirmDeleteFolder(true);
      return;
    }
    try {
      await deleteDisciplineFolder(selectedFolder.id);
      setConfirmDeleteFolder(false);
      navigate("/disciplines");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete that folder.");
    }
  };

  const folderSheet = (
    <Sheet
      open={folderSheetOpen}
      onClose={() => setFolderSheetOpen(false)}
      title={editingFolder ? `Rename ${editingFolder.name}` : "New folder"}
      description={editingFolder ? "The folder name changes. Disciplines inside it stay the same." : "Group disciplines like Health, Learning, or Habits to Quit."}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setFolderSheetOpen(false)}>Cancel</Button>
          <Button size="sm" onClick={() => void saveFolder()}>{editingFolder ? "Save name" : "Create folder"}</Button>
        </div>
      }
    >
      <Field label="Folder name">
        <Input
          autoFocus
          maxLength={60}
          value={folderName}
          placeholder="Health"
          onChange={(event) => setFolderName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void saveFolder();
          }}
        />
      </Field>
      <ErrorText>{folderError}</ErrorText>
    </Sheet>
  );

  if (folderMissing) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="Disciplines" title="Folder not found" description="That folder may have been deleted. Your disciplines are still in All Disciplines." />
        <Link to="/disciplines" className="pressable inline-flex rounded-full px-2 py-1 text-[12.5px] font-medium text-[#b98cff] hover:text-white">Open All Disciplines</Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={selectedFolder ? "Folder progress" : "Your systems"}
        title={selectedFolder ? selectedFolder.name : "Disciplines"}
        description="Everything you track lives here. Build a habit or quit one, and turn any of them on or off."
        action={
          <Button size="sm" onClick={openCreate}>
            <Plus size={14} /> New discipline
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5" aria-label="Discipline folders">
        <Link
          to="/disciplines"
          className={cn(
            "pressable inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors",
            !folderId
              ? "border-[#7a2ff2]/50 bg-[#7a2ff2]/15 text-white"
              : "border-white/[0.08] bg-white/[0.02] text-white/45 hover:text-white"
          )}
        >
          All Disciplines
        </Link>
        {folders.map((folder) => (
          <Link
            key={folder.id}
            to={`/disciplines/folder/${folder.id}`}
            className={cn(
              "pressable inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors",
              folderId === folder.id
                ? "border-[#7a2ff2]/50 bg-[#7a2ff2]/15 text-white"
                : "border-white/[0.08] bg-white/[0.02] text-white/45 hover:text-white"
            )}
          >
            <Folder size={12} className="shrink-0" />
            <span className="break-words">{folder.name}</span>
          </Link>
        ))}
        <button
          type="button"
          onClick={openNewFolder}
          className="pressable inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-white/[0.12] px-3 py-1.5 text-[11.5px] font-medium text-white/40 transition-colors hover:border-[#7a2ff2]/40 hover:text-white"
        >
          <FolderPlus size={13} /> New Folder
        </button>
      </div>

      {selectedFolder ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 p-3.5">
          <div className="min-w-0 flex-1 basis-[12rem]">
            <p className="break-words text-[12.5px] font-medium leading-snug text-white/80">{selectedFolder.name}</p>
            <p className={cn("mt-0.5 break-words text-[10.5px] leading-snug", confirmDeleteFolder ? "text-[#ffd27a]" : "text-white/35")}>
              {confirmDeleteFolder
                ? `Delete this folder? Its ${inView.length === 1 ? "discipline stays" : "disciplines stay"} in All Disciplines and move to Unfiled. Logs and streaks are kept.`
                : `${inView.length} ${inView.length === 1 ? "discipline" : "disciplines"}. Moving a discipline here keeps its logs, history and streaks.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => openRenameFolder(selectedFolder)}>
              <Pencil size={13} /> Rename
            </Button>
            <Button size="sm" variant={confirmDeleteFolder ? "danger" : "ghost"} onClick={() => void removeFolder()}>
              <Trash2 size={13} /> {confirmDeleteFolder ? "Confirm delete folder" : "Delete folder"}
            </Button>
          </div>
        </Card>
      ) : null}

      <section>
        <SectionHeader
          title={selectedFolder ? `${selectedFolder.name} progress` : "All disciplines progress"}
          description="Each discipline uses its own tracking rules and units. Open one to see its full history and streak."
          action={<Pill>{activeInView.length} active · 30 days</Pill>}
          className="mb-3"
        />
        {activeInView.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {activeInView.map((discipline) => (
              <DisciplineStatCard
                key={discipline.id}
                discipline={discipline}
                activities={activities}
                grouped={grouped}
                from={from}
                today={today}
                days={30}
                weekStartsOn={weekStartsOn}
                booksCompleted={booksCompleted}
                justTrack={isJustTrackDiscipline(quickLogPrefs, discipline.id)}
              />
            ))}
          </div>
        ) : (
          <Card className="border-dashed px-4 py-6 text-center">
            <p className="text-[12px] leading-5 text-white/40">
              {selectedFolder ? "No active disciplines in this folder yet. Add one here, or move an existing discipline into it." : "No active disciplines yet. Create one to start tracking."}
            </p>
          </Card>
        )}
      </section>

      <Card className="border-white/[0.06] bg-white/[0.02] p-4">
        <SectionHeader
          title="Start with what you have"
          description="Water, meals, meditation, reading, exercise and sleep are ready to use. Sleep holds both bedtime and wake up. You can rename them, change their target, or add your own habit."
        />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {TRACKING_TYPE_OPTIONS.map((option) => (
            <Pill key={option.value} className="border-transparent bg-white/[0.04] text-white/45">{option.label}</Pill>
          ))}
        </div>
      </Card>

      <section>
        <SectionHeader
          title={selectedFolder ? `Disciplines in ${selectedFolder.name}` : "Manage disciplines"}
          description="Edit targets, choose a folder, or turn a discipline on and off."
          className="mb-3"
        />
        {inView.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {inView.map((discipline) => {
              const target = targetForDate(discipline, "9999-12-31");
              const quitting = isQuitDiscipline(discipline);
              const count = counts.get(discipline.id) ?? 0;
              const disabled = !discipline.enabled || Boolean(discipline.archivedAt);
              const folder = folders.find((item) => item.id === discipline.folderId);
              return (
                <Card key={discipline.id} className={cn("flex flex-col p-4 transition-opacity", disabled && "opacity-55")}>
                  <div className="flex items-start gap-2.5">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}
                    >
                      <DisciplineIcon name={discipline.icon} size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[14px] font-medium leading-snug text-white/90">{discipline.name}</p>
                      <p className="mt-0.5 break-words text-[11px] leading-4 text-white/35">
                        {discipline.id === "sleep" ? "Bedtime and wake up, together." : discipline.description || "No description"}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!disabled}
                      aria-label={`${disabled ? "Enable" : "Disable"} ${discipline.name}`}
                      onClick={() => void toggle(discipline)}
                      className={cn(
                        "pressable relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors duration-200 ease-[var(--ease-soft)]",
                        !disabled ? "border-[#7a2ff2]/40 bg-[#7a2ff2]/80" : "border-white/[0.12] bg-white/[0.06]"
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-[left] duration-200 ease-[var(--ease-soft)]",
                          !disabled ? "left-[1.15rem]" : "left-0.5"
                        )}
                      />
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {quitting ? <Pill tone="warning">Quit a habit</Pill> : <Pill>{trackingLabel(discipline.tracking)}</Pill>}
                    <Pill>{discipline.kind === "builtin" ? "Built-in" : "Custom"}</Pill>
                    {folder ? <Pill><Folder size={9} /> {folder.name}</Pill> : null}
                    <Pill>{count} {quitting ? (count === 1 ? "log" : "logs") : count === 1 ? "entry" : "entries"}</Pill>
                  </div>

                  <p className="mt-3 text-[11.5px] text-white/45">
                    {quitting ? (
                      <>
                        <span className="text-white/30">Goal · </span>
                        Log only when it happens. Days without a log count as clean · since {formatDate(quitStartKey(discipline))}
                      </>
                    ) : (
                      <>
                        <span className="text-white/30">Target · </span>
                        {targetLabel(target)}
                        {target.daysPerWeek ? ` · ${target.daysPerWeek} days a week` : ""}
                      </>
                    )}
                  </p>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(discipline)}>
                        <Pencil size={13} /> Edit
                      </Button>
                    </div>
                    <ActionMenu
                      label={`More options for ${discipline.name}`}
                      items={[
                        { label: "Edit", icon: <Pencil size={14} />, onSelect: () => openEdit(discipline) },
                        { label: "Move to Folder", icon: <Folder size={14} />, onSelect: () => openMove(discipline) },
                        ...(discipline.kind === "custom"
                          ? [{
                              label: "Delete",
                              icon: <Trash2 size={14} />,
                              tone: "danger" as const,
                              onSelect: () => {
                                setDeleteError(null);
                                setDeleteTargetId(discipline.id);
                              }
                            }]
                          : [])
                      ]}
                    />
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="border-dashed px-4 py-6 text-center">
            <p className="text-[12px] leading-5 text-white/40">No disciplines here yet. Use New discipline to add the first one.</p>
          </Card>
        )}
      </section>

      <ErrorText>{error && !formOpen ? error : undefined}</ErrorText>

      <Sheet
        open={Boolean(deleting)}
        onClose={() => setDeleteTargetId(null)}
        title={`Delete ${deleting?.name ?? "discipline"}?`}
        description={
          deletingCount
            ? `This permanently deletes the discipline and its ${deletingCount} ${deletingCount === 1 ? "entry" : "entries"}. This cannot be undone. Export a backup first if you may want this history later.`
            : "This permanently deletes the discipline. This cannot be undone."
        }
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDeleteTargetId(null)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={() => deleting && void remove(deleting)}>
              <Trash2 size={13} /> Delete discipline
            </Button>
          </div>
        }
      >
        <ErrorText>{deleteError}</ErrorText>
      </Sheet>

      <Sheet
        open={Boolean(moving)}
        onClose={() => setMoveId(null)}
        title={`Move ${moving?.name ?? "discipline"} to folder`}
        description="Folders only group disciplines. Logs, history, streaks and Quick Log stay unchanged."
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 text-[10.5px] leading-snug text-white/30">Keep its place in Quick Log</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setMoveId(null)}>Cancel</Button>
              <Button
                size="sm"
                disabled={moveSaving || (moveFolderId === "new" && !moveNewFolderName.trim())}
                onClick={() => void saveMove()}
              >
                {moveFolderId === "new" ? "Create Folder & Move" : "Move to Folder"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-[12px] leading-5 text-white/45">
            Choose a folder for <span className="font-medium text-white/80">{moving?.name}</span>.
          </p>
          <div role="radiogroup" aria-label="Choose folder" className="space-y-2">
            <button
              type="button"
              role="radio"
              aria-checked={moveFolderId === ""}
              onClick={() => setMoveFolderId("")}
              className={cn(
                "pressable flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] font-medium",
                moveFolderId === ""
                  ? "border-[#7a2ff2]/50 bg-[#7a2ff2]/12 text-white"
                  : "border-white/[0.07] bg-white/[0.025] text-white/65 hover:text-white"
              )}
            >
              <span>No folder</span>
              {moveFolderId === "" ? <Check size={15} className="shrink-0 text-[#b98cff]" /> : null}
            </button>
            {folders.map((folder) => {
              const selected = moveFolderId === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setMoveFolderId(folder.id)}
                  className={cn(
                    "pressable flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left",
                    selected
                      ? "border-[#7a2ff2]/50 bg-[#7a2ff2]/12 text-white"
                      : "border-white/[0.07] bg-white/[0.025] text-white/65 hover:text-white"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Folder size={14} className="shrink-0" />
                    <span className="break-words text-[12.5px] font-medium">{folder.name}</span>
                  </span>
                  {selected ? <Check size={15} className="shrink-0 text-[#b98cff]" /> : null}
                </button>
              );
            })}
          </div>
          <div
            className={cn(
              "rounded-2xl border p-3 transition-colors",
              moveFolderId === "new" ? "border-[#7a2ff2]/40 bg-[#7a2ff2]/[0.06]" : "border-white/[0.07] bg-black/10"
            )}
          >
            <Field label="New Folder" hint="Create it and move this discipline in one step.">
              <Input
                maxLength={60}
                value={moveNewFolderName}
                placeholder="Learning"
                onFocus={() => setMoveFolderId("new")}
                onChange={(event) => {
                  setMoveNewFolderName(event.target.value);
                  setMoveFolderId("new");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && moveNewFolderName.trim()) void saveMove();
                }}
              />
            </Field>
          </div>
          <ErrorText>{moveError}</ErrorText>
        </div>
      </Sheet>

      <Sheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : "New discipline"}
        description={
          editing
            ? form.mode === "quit"
              ? "The goal stays the same. You can change the start date to include earlier progress; clean days and logs recalculate automatically."
              : "Target changes start today and join this discipline's target history."
            : "Choose whether you are building a habit or quitting one."
        }
        wide
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 text-[10px] leading-snug text-white/25">{editing ? "History is preserved" : "Saved locally"}</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={() => void save()}>{editing ? "Save changes" : "Create discipline"}</Button>
            </div>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {editing ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 sm:col-span-2">
              <p className="text-[11px] leading-4 text-white/45">Goal · Mode is chosen when you create a discipline.</p>
              <Pill tone={form.mode === "quit" ? "warning" : "neutral"}>
                {form.mode === "quit" ? "Quit a habit" : "Build a habit"}
              </Pill>
            </div>
          ) : (
            <Field label="Goal" className="sm:col-span-2" hint={form.mode === "quit" ? "Only log it when it happens. A finished day with no log counts as a clean day; today stays in progress until it ends." : "Log progress toward a daily or weekly target."}>
              <SegmentedControl
                label="Goal"
                value={form.mode}
                options={[
                  { value: "build", label: "Build a habit" },
                  { value: "quit", label: "Quit a habit" }
                ]}
                onChange={(mode) => setForm({ ...form, mode })}
              />
            </Field>
          )}
          <Field label="Name" className="sm:col-span-2">
            <Input value={form.name} placeholder={form.mode === "quit" ? "Quit coffee" : "Evening walk"} maxLength={40} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Description" className="sm:col-span-2">
            <Textarea rows={2} value={form.description} placeholder={form.mode === "quit" ? "Why you want to stop" : "Why this matters to you"} maxLength={140} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <Field label="Folder" className="sm:col-span-2" hint="Folders only group disciplines. Logs, history and streaks stay with the discipline.">
            <Select value={form.folderId} onChange={(event) => setForm({ ...form, folderId: event.target.value })}>
              <option value="">No folder</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>{folder.name}</option>
              ))}
            </Select>
          </Field>

          {form.mode === "build" ? (
            <>
              <Field label="Tracking type">
                <ThemeSelect
                  label="Tracking type"
                  value={form.tracking}
                  options={TRACKING_TYPE_OPTIONS.map((option) => ({
                    value: option.value,
                    label: option.label,
                    description: option.example
                  }))}
                  onChange={(value) => changeTracking(value as TrackingType)}
                />
              </Field>
              <Field label="Unit">
                <ThemeSelect
                  label="Unit"
                  value={customUnit ? CUSTOM_UNIT_VALUE : form.unit}
                  options={[
                    ...UNIT_OPTIONS[form.tracking].map((option) => ({ value: option.value, label: option.label })),
                    { value: CUSTOM_UNIT_VALUE, label: "Custom unit", description: "Type your own short unit" }
                  ]}
                  onChange={(value) => {
                    if (value === CUSTOM_UNIT_VALUE) {
                      setCustomUnit(true);
                      setForm((current) => ({
                        ...current,
                        unit: unitIsSuggested(current.tracking, current.unit) ? "" : current.unit
                      }));
                    } else {
                      setCustomUnit(false);
                      setForm((current) => ({ ...current, unit: value }));
                    }
                  }}
                  hint={customUnit ? "Type the unit shown in logs and stats." : "Shown in logs, stats and targets."}
                />
                {customUnit ? (
                  <Input
                    className="mt-2"
                    value={form.unit}
                    maxLength={20}
                    placeholder="e.g. cups, chapters, laps"
                    aria-label="Custom unit"
                    onChange={(event) => setForm({ ...form, unit: event.target.value })}
                  />
                ) : null}
              </Field>
              <Field label="Target amount">
                <Input type="number" min="0" inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
              </Field>
              <Field label="Target period">
                <Select value={form.period} onChange={(event) => setForm({ ...form, period: event.target.value as TargetPeriod })}>
                  <option value="daily">Per day</option>
                  <option value="weekly">Per week</option>
                </Select>
              </Field>
              <Field label="Days per week (optional)" hint="For flexible weekly targets, like 4 workouts a week.">
                <Input type="number" min="1" max="7" inputMode="numeric" value={form.daysPerWeek} placeholder="—" onChange={(event) => setForm({ ...form, daysPerWeek: event.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <FormPreview mode="build" tracking={form.tracking} unit={form.unit} name={form.name} />
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 sm:col-span-2">
                <p className="text-[11.5px] leading-relaxed text-white/50">
                  You only log it when it happens. Days with no log count as clean after they end, today stays in progress, and each log breaks the streak.
                </p>
              </div>
              <Field label="When did you start tracking?" className="sm:col-span-2">
                <SegmentedControl
                  label="When did you start tracking?"
                  value={form.quitStart}
                  options={[
                    { value: "today", label: "Start today" },
                    { value: "date", label: "I already started" }
                  ]}
                  onChange={(quitStart) => setForm({ ...form, quitStart })}
                />
              </Field>
              {form.quitStart === "date" ? (
                <>
                  <Field label="Start date" hint="Days before this date stay blank. Choose the day you began tracking.">
                    <Input
                      type="date"
                      max={todayKey()}
                      value={form.startedOn}
                      onChange={(event) => setForm({ ...form, startedOn: event.target.value })}
                    />
                  </Field>
                  {form.startedOn && form.startedOn < todayKey() ? (
                    <Field
                      label="Were all days since then habit-free?"
                      className="sm:col-span-1"
                      hint={
                        form.pastClean === "yes"
                          ? "Those days count as clean days in your streak."
                          : "Past days stay blank. After saving, add a log for each day you slipped."
                      }
                    >
                      <SegmentedControl
                        label="Past days"
                        value={form.pastClean}
                        options={[
                          { value: "yes", label: "Yes, habit-free" },
                          { value: "no", label: "No, I slipped" }
                        ]}
                        onChange={(pastClean) => setForm({ ...form, pastClean })}
                      />
                    </Field>
                  ) : null}
                </>
              ) : null}
              <div className="sm:col-span-2">
                <FormPreview mode="quit" tracking="event" unit="log" name={form.name} />
              </div>
            </>
          )}

          <Field label="Accent colour">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Use ${color}`}
                  aria-pressed={form.color === color}
                  onClick={() => setForm({ ...form, color })}
                  className={cn("pressable h-7 w-7 rounded-full border-2", form.color === color ? "border-white/80" : "border-transparent hover:scale-105")}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </Field>
          <Field label="Icon" className="sm:col-span-2">
            <IconPicker value={form.icon} onChange={(icon) => setForm({ ...form, icon })} />
          </Field>
        </div>
        <ErrorText>{error && formOpen ? error : undefined}</ErrorText>
      </Sheet>
      {folderSheet}
    </div>
  );
}
