import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, X } from "lucide-react";
import { db } from "../../lib/db";
import { nowIso } from "../../lib/date";
import { makeNote, NOTE_MAX_LENGTH, normalizeNotes, NOTES_SETTING_KEY } from "../../lib/notes";
import { setSetting } from "../../lib/repo";
import { newId } from "../../lib/utils";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { ErrorText, Input } from "../ui/field";

/** Compact task and reminder list saved in Kivo's existing settings storage. */
export function Notes() {
  const stored = useLiveQuery(() => db.settings.get(NOTES_SETTING_KEY), [], undefined);
  const notes = normalizeNotes(stored?.value);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: ReturnType<typeof normalizeNotes>) => {
    await setSetting(NOTES_SETTING_KEY, next);
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const note = makeNote(newId(), text, nowIso());
    if (!note) return;
    setBusy(true);
    try {
      await save([...notes, note]);
      setText("");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that note.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await save(notes.filter((note) => note.id !== id));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that note.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-white/85">Notes</h2>
        {notes.length ? <span className="text-[10px] text-white/30">{notes.length} {notes.length === 1 ? "note" : "notes"}</span> : null}
      </div>
      <form onSubmit={(event) => void add(event)} className="mt-2.5 flex min-w-0 items-center gap-2">
        <Input
          value={text}
          maxLength={NOTE_MAX_LENGTH}
          aria-label="Add a note or reminder"
          placeholder="Add a short task or reminder"
          className="min-w-0 flex-1 py-2 text-[12.5px]"
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={busy || !text.trim()} className="shrink-0">
          <Plus size={13} /> Add
        </Button>
      </form>
      {notes.length ? (
        <ul className="mt-2.5 space-y-1.5">
          {notes.map((note) => (
            <li
              key={note.id}
              className="flex min-w-0 items-start justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2"
            >
              <span className="min-w-0 flex-1 break-words pt-0.5 text-[12px] leading-snug text-white/75">{note.text}</span>
              <button
                type="button"
                aria-label={`Remove note: ${note.text}`}
                disabled={busy}
                onClick={() => void remove(note.id)}
                className="pressable -mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/35 transition-colors hover:bg-white/[0.06] hover:text-[#ff9d82]"
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
