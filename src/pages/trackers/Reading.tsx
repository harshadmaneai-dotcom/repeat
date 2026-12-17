import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Check, Plus, Trash2 } from "lucide-react";
import { db } from "../../lib/db";
import { formatShortDate, lastNDays, relativeDayLabel, todayKey } from "../../lib/date";
import { addChapter, createBook, deleteBook, deleteChapter, logReadingSession, updateBook } from "../../lib/repo";
import { useLogWhen } from "../../lib/useLogWhen";
import { useLogIntent } from "../../lib/logIntent";
import { consistencyForRange, formatAmount, groupByDate, progressForDate, readingStats, streakFor } from "../../lib/stats";
import type { Activity, Book, BookStatus, Chapter } from "../../lib/types";
import { ActivityEditorSheet } from "../../components/tracker/ActivityEditorSheet";
import { DateTimeField } from "../../components/tracker/DateTimeField";
import { DayTimeline } from "../../components/tracker/DayTimeline";
import { PageHeader, Pill, StatTile } from "../../components/ui/misc";
import { Card, GlowCard, SectionHeader } from "../../components/ui/card";
import { Button, IconButton } from "../../components/ui/button";
import { ErrorText, Field, Input, Select, Textarea } from "../../components/ui/field";
import { Progress } from "../../components/ui/progress";
import { Sheet } from "../../components/ui/sheet";
import { cn } from "../../lib/utils";

const STATUS_LABELS: Record<BookStatus, string> = {
  want: "Want to read",
  reading: "Reading",
  completed: "Completed",
  paused: "Paused"
};

export function ReadingPage() {
  const reading = useLiveQuery(() => db.disciplines.get("reading"), [], undefined);
  const activities = useLiveQuery(() => db.activities.where("disciplineId").equals("reading").toArray(), [], []);
  const books = useLiveQuery(() => db.books.orderBy("updatedAt").reverse().toArray(), [], []);
  const weekSetting = useLiveQuery(() => db.settings.get("weekStart"), [], undefined);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [bookForm, setBookForm] = useState({ title: "", author: "", totalPages: "", status: "reading" as BookStatus, coverUrl: "" });
  const when = useLogWhen();
  const [sessionForm, setSessionForm] = useState({ chapterId: "", pageStart: "", pageEnd: "", duration: "", note: "" });
  const [chapterForm, setChapterForm] = useState({ title: "", startPage: "", endPage: "" });
  const chapters = useLiveQuery<Chapter[], Chapter[]>(
    () => (selectedBookId ? db.chapters.where("bookId").equals(selectedBookId).sortBy("createdAt") : Promise.resolve([] as Chapter[])),
    [selectedBookId],
    []
  );
  const selectedBook = books.find((book) => book.id === selectedBookId) ?? null;
  const lastBookRef = useRef<Book | null>(null);
  if (selectedBook) lastBookRef.current = selectedBook;
  const shownBook = selectedBook ?? lastBookRef.current;

  const weekStartsOn: 0 | 1 = weekSetting?.value === "sunday" ? 0 : 1;
  const today = todayKey();
  const grouped = useMemo(() => groupByDate(activities), [activities]);
  const disciplinesById = useMemo(() => (reading ? new Map([[reading.id, reading]]) : new Map()), [reading]);
  const booksById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const progress = reading ? progressForDate(reading, grouped, today, weekStartsOn) : null;
  const recentKeys = lastNDays(30);
  const stats = readingStats(activities.filter((activity) => activity.localDate >= recentKeys[0]!));
  const bookSessions = selectedBookId ? activities.filter((activity) => activity.bookId === selectedBookId).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)) : [];
  const readingDays = [...grouped.keys()].filter((key) => key >= recentKeys[0]!).sort((a, b) => b.localeCompare(a)).slice(0, 5);
  const booksCompleted = books.filter((book) => book.status === "completed").length;
  const consistency = reading ? consistencyForRange(reading, grouped, recentKeys[0]!, today, weekStartsOn) : { met: 0, total: 0, pct: 0 };
  const streak = reading ? streakFor(reading, grouped, today, weekStartsOn) : { count: 0, unit: "day" as const };

  const flashMessage = (message: string) => {
    setFlash(message);
    setError(null);
    window.setTimeout(() => setFlash((current) => (current === message ? null : current)), 3500);
  };

  const openBook = (book: Book) => {
    setSelectedBookId(book.id);
    const start = String(Math.min(book.totalPages, Math.max(1, book.currentPage || 1)));
    setSessionForm({ chapterId: "", pageStart: start, pageEnd: start, duration: "", note: "" });
    when.reset();
    setChapterForm({ title: "", startPage: "", endPage: "" });
    setError(null);
  };

  const addBook = async () => {
    try {
      const book = await createBook({
        title: bookForm.title,
        author: bookForm.author,
        totalPages: Number(bookForm.totalPages),
        status: bookForm.status,
        coverUrl: bookForm.coverUrl || null
      });
      setBookForm({ title: "", author: "", totalPages: "", status: "reading", coverUrl: "" });
      setAddOpen(false);
      flashMessage(`"${book.title}" added`);
      openBook(book);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that book.");
    }
  };

  const changeStatus = async (book: Book, status: BookStatus) => {
    try {
      await updateBook(book.id, { status });
      flashMessage(`Marked as ${STATUS_LABELS[status].toLowerCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that book.");
    }
  };

  const saveChapter = async () => {
    if (!selectedBook) return;
    try {
      await addChapter({
        bookId: selectedBook.id,
        title: chapterForm.title,
        startPage: chapterForm.startPage ? Number(chapterForm.startPage) : null,
        endPage: chapterForm.endPage ? Number(chapterForm.endPage) : null
      });
      setChapterForm({ title: "", startPage: "", endPage: "" });
      flashMessage("Chapter added");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that chapter.");
    }
  };

  const saveSession = async () => {
    if (!reading || !selectedBook) return;
    try {
      const start = Number(sessionForm.pageStart);
      const end = Number(sessionForm.pageEnd);
      const duration = sessionForm.duration ? Number(sessionForm.duration) : null;
      const activity = await logReadingSession({
        disciplineId: reading.id,
        bookId: selectedBook.id,
        chapterId: sessionForm.chapterId || null,
        pageStart: start,
        pageEnd: end,
        durationSec: duration != null ? Math.round(duration * 60) : null,
        note: sessionForm.note,
        occurredAt: when.at()
      });
      when.reset();
      flashMessage(`Saved · ${activity.pagesRead ?? 0} pages`);
      setSessionForm((current) => ({
        ...current,
        chapterId: "",
        pageStart: String(end),
        pageEnd: String(Math.min(selectedBook.totalPages, end + 1)),
        duration: "",
        note: ""
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that reading session.");
    }
  };

  const removeChapter = async (id: string) => {
    try {
      await deleteChapter(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that chapter.");
    }
  };

  const removeBook = async (book: Book) => {
    if (!window.confirm(`Delete "${book.title}"? Reading sessions stay in your calendar without the book link.`)) return;
    try {
      await deleteBook(book.id);
      setSelectedBookId(null);
      flashMessage("Book deleted");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete that book.");
    }
  };

  useLogIntent(Boolean(reading && progress), () => {
    if (selectedBookId) return;
    if (books.length) openBook(books[0]!);
    else setAddOpen(true);
  });

  if (!reading || !progress) {
    return <Card>Reading tracking is unavailable.</Card>;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Discipline"
        title="Reading"
        description={reading.description}
        action={
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus size={14} /> Add book
          </Button>
        }
      />

      <GlowCard color={reading.color} className="p-4 sm:p-5">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1 basis-[12rem]">
            <p className="text-[11px] text-white/45">Read today</p>
            <p className="mt-1 break-words text-[32px] font-semibold leading-tight tracking-[-0.03em] text-white">
              {formatAmount(progress.current, "pages")}<span className="whitespace-nowrap text-[14px] font-normal leading-snug text-white/35"> of {formatAmount(progress.target, "pages")}</span>
            </p>
            <p className="mt-1.5 text-[11.5px] text-white/40">
              {streak.count}-day streak · {consistency.pct}% consistent over 30 days
            </p>
          </div>
          <Pill tone={progress.met ? "success" : "neutral"}>
            {progress.met ? <><Check size={10} /> Target met</> : `${progress.pct}%`}
          </Pill>
        </div>
        <Progress value={progress.pct} color={reading.color} className="relative z-10 mt-4" height={6} />
      </GlowCard>

      <section>
        <SectionHeader title="Library" description="Books, chapters and progress. Everything stays on this device." className="mb-3" />
        {books.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {books.map((book) => {
              const pct = Math.min(100, Math.round((book.currentPage / book.totalPages) * 100));
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => openBook(book)}
                  className="pressable group flex w-full min-w-0 items-start gap-3 rounded-[22px] border border-white/[0.07] bg-[#1b1b1e] p-3.5 text-left transition-all hover:border-[#4d8df7]/25 hover:bg-[#1d1f25]"
                >
                  <div className="flex h-[74px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#4d8df7]/10 text-[#8db8ff]">
                    {book.coverUrl ? (
                      <img src={book.coverUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <BookOpen size={20} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1.5">
                      <div className="min-w-0 flex-1 basis-[9rem]">
                        <p className="break-words text-[13.5px] font-medium leading-snug text-white/90">{book.title}</p>
                        <p className="mt-0.5 break-words text-[10.5px] leading-snug text-white/35">{book.author || "Unknown author"}</p>
                      </div>
                      <Pill tone={book.status === "completed" ? "success" : book.status === "reading" ? "accent" : "neutral"} className="shrink-0">
                        {STATUS_LABELS[book.status]}
                      </Pill>
                    </div>
                    <div className="mt-3">
                      <Progress value={pct} color="#4d8df7" height={4} />
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-[10px] leading-snug text-white/30">
                        <span>{book.currentPage} / {book.totalPages} pages</span>
                        <span>{pct}%</span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <Card className="flex flex-col items-center gap-3 py-8 text-center">
            <BookOpen size={22} className="text-[#4d8df7]" />
            <div>
              <p className="text-[14px] font-medium text-white/85">Your shelf is empty.</p>
              <p className="mt-1 text-[12px] text-white/40">Add a book to start recording pages and sessions.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setAddOpen(true)}>
              <Plus size={14} /> Add your first book
            </Button>
          </Card>
        )}
      </section>

      <div className="stat-grid">
        <StatTile label="Pages · 30 days" value={formatAmount(stats.pages, "pages")} />
        <StatTile label="Sessions" value={stats.sessions} note={`${stats.days} active days`} />
        <StatTile label="Books finished" value={booksCompleted} />
      </div>

      <div aria-live="polite" className={cn("-mt-2 min-h-5 text-[11px]", flash ? "text-[#8db8ff]" : "text-transparent")}>
        {flash ?? "."}
      </div>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Recent reading"
          description="Sessions appear in the unified calendar too."
          action={<Pill>{formatAmount(stats.pages, "pages")} in 30 days</Pill>}
        />
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {readingDays.length ? readingDays.map((key) => (
            <div key={key}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
                <p className="text-[10.5px] font-medium leading-snug text-white/40">{relativeDayLabel(key)}</p>
                <p className="text-[10px] leading-snug text-white/25">{formatShortDate(key)}</p>
              </div>
              <DayTimeline
                activities={grouped.get(key) ?? []}
                disciplinesById={disciplinesById}
                booksById={booksById}
                onSelect={setEditing}
                showGaps={false}
              />
            </div>
          )) : (
            <p className="text-[12px] leading-5 text-white/30">Log a session from a book and it will appear here and on the calendar.</p>
          )}
        </div>
        <ErrorText>{error}</ErrorText>
      </Card>

      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add a book"
        description="Only the title and page count are required."
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={() => void addBook()}>Add book</Button>
          </div>
        }
      >
        <div className="space-y-4" data-log-form>
          <Field label="Title">
            <Input value={bookForm.title} placeholder="The book's title" onChange={(event) => setBookForm({ ...bookForm, title: event.target.value })} />
          </Field>
          <Field label="Author (optional)">
            <Input value={bookForm.author} placeholder="Author" onChange={(event) => setBookForm({ ...bookForm, author: event.target.value })} />
          </Field>
          <div className="fluid-grid">
            <Field label="Total pages">
              <Input type="number" min="1" inputMode="numeric" value={bookForm.totalPages} placeholder="320" onChange={(event) => setBookForm({ ...bookForm, totalPages: event.target.value })} />
            </Field>
            <Field label="Status">
              <Select value={bookForm.status} onChange={(event) => setBookForm({ ...bookForm, status: event.target.value as BookStatus })}>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Cover image URL (optional)" hint="A direct image link. Leave blank for a simple cover.">
            <Input value={bookForm.coverUrl} placeholder="https://…" onChange={(event) => setBookForm({ ...bookForm, coverUrl: event.target.value })} />
          </Field>
          <ErrorText>{error}</ErrorText>
        </div>
      </Sheet>

      {shownBook ? (
        <Sheet
          open={Boolean(selectedBook)}
          onClose={() => setSelectedBookId(null)}
          title={shownBook.title}
          description={shownBook.author || "Unknown author"}
          wide
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="ghost" size="sm" onClick={() => void removeBook(shownBook)}>
                <Trash2 size={14} /> Delete book
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setSelectedBookId(null)}>Close</Button>
            </div>
          }
        >
          <div className="space-y-5">
            <div className="flex flex-wrap gap-4">
              <div className="flex h-[104px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#4d8df7]/10 text-[#8db8ff]">
                {shownBook.coverUrl ? <img src={shownBook.coverUrl} alt="" className="h-full w-full object-cover" /> : <BookOpen size={24} />}
              </div>
              <div className="min-w-0 flex-1 basis-[11rem]">
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    className="w-full min-w-0 sm:max-w-[12rem]"
                    value={shownBook.status}
                    onChange={(event) => void changeStatus(shownBook, event.target.value as BookStatus)}
                  >
                    {Object.entries(STATUS_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </Select>
                  <Pill>{shownBook.currentPage} / {shownBook.totalPages} pages</Pill>
                </div>
                <div className="mt-3">
                  <Progress value={Math.min(100, (shownBook.currentPage / shownBook.totalPages) * 100)} color="#4d8df7" />
                  <p className="mt-1.5 text-[10.5px] text-white/30">
                    {Math.round(Math.min(100, (shownBook.currentPage / shownBook.totalPages) * 100))}% complete
                    {shownBook.startedOn ? ` · started ${formatShortDate(shownBook.startedOn)}` : ""}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <SectionHeader title="Chapters" description="Optional structure for bigger books." />
              {chapters.length ? (
                <div className="mt-2 space-y-1.5">
                  {chapters.map((chapter) => (
                    <div key={chapter.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                      <div className="min-w-0 flex-1 basis-[9rem]">
                        <p className="break-words text-[12px] leading-snug text-white/75">{chapter.title}</p>
                        {chapter.startPage != null ? (
                          <p className="text-[10px] text-white/30">p. {chapter.startPage}{chapter.endPage != null ? `–${chapter.endPage}` : ""}</p>
                        ) : null}
                      </div>
                      <IconButton label={`Delete ${chapter.title}`} tone="danger" onClick={() => void removeChapter(chapter.id)}>
                        <Trash2 size={13} />
                      </IconButton>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11.5px] text-white/30">No chapters yet. You can log sessions without them.</p>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)_minmax(0,0.6fr)_auto]">
                <Input className="col-span-2 sm:col-span-1" placeholder="Chapter title" value={chapterForm.title} onChange={(event) => setChapterForm({ ...chapterForm, title: event.target.value })} />
                <Input type="number" inputMode="numeric" placeholder="From" value={chapterForm.startPage} onChange={(event) => setChapterForm({ ...chapterForm, startPage: event.target.value })} />
                <Input type="number" inputMode="numeric" placeholder="To" value={chapterForm.endPage} onChange={(event) => setChapterForm({ ...chapterForm, endPage: event.target.value })} />
                <Button size="sm" variant="secondary" className="col-span-2 sm:col-span-1" onClick={() => void saveChapter()}>Add</Button>
              </div>
            </div>

            <div data-log-form>
              <SectionHeader title="Log a session" description="Pages are calculated from the start and end page." />
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <Field label="Chapter (optional)">
                  <Select value={sessionForm.chapterId} onChange={(event) => setSessionForm({ ...sessionForm, chapterId: event.target.value })}>
                    <option value="">No chapter</option>
                    {chapters.map((chapter) => (
                      <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="When">
                  <DateTimeField
                    value={when.value}
                    onChange={when.setValue}
                    label="Session time"
                  />
                </Field>
                <div className="fluid-grid">
                  <Field label="Start page">
                    <Input type="number" inputMode="numeric" min="1" value={sessionForm.pageStart} onChange={(event) => setSessionForm({ ...sessionForm, pageStart: event.target.value })} />
                  </Field>
                  <Field label="End page">
                    <Input type="number" inputMode="numeric" min="1" value={sessionForm.pageEnd} onChange={(event) => setSessionForm({ ...sessionForm, pageEnd: event.target.value })} />
                  </Field>
                </div>
                <Field label="Duration (minutes, optional)">
                  <Input type="number" min="0" inputMode="numeric" value={sessionForm.duration} onChange={(event) => setSessionForm({ ...sessionForm, duration: event.target.value })} />
                </Field>
              </div>
              <Field label="Notes (optional)" className="mt-3">
                <Textarea value={sessionForm.note} placeholder="A line about this session" onChange={(event) => setSessionForm({ ...sessionForm, note: event.target.value })} />
              </Field>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] leading-snug text-white/30">
                  {sessionForm.pageStart && sessionForm.pageEnd
                    ? `${Math.max(0, Number(sessionForm.pageEnd) - Number(sessionForm.pageStart))} pages`
                    : "Set a page range"}
                </p>
                <Button size="sm" onClick={() => void saveSession()}>
                  <Plus size={14} /> Save session
                </Button>
              </div>
              <ErrorText>{error}</ErrorText>
            </div>

            <div>
              <SectionHeader title="Sessions for this book" description="Tap a session to edit or delete it." />
              <div className="mt-2">
                <DayTimeline
                  activities={bookSessions}
                  disciplinesById={disciplinesById}
                  booksById={booksById}
                  onSelect={setEditing}
                  showGaps={false}
                  emptyLabel="No sessions for this book yet."
                />
              </div>
            </div>
          </div>
        </Sheet>
      ) : null}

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
