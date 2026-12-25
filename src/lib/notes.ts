export interface QuickNote {
  id: string;
  text: string;
  createdAt: string;
}

export const NOTES_SETTING_KEY = "notes";
export const NOTE_MAX_LENGTH = 160;

export function normalizeNotes(value: unknown): QuickNote[] {
  if (!Array.isArray(value)) return [];
  const notes: QuickNote[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as { id?: unknown; text?: unknown; createdAt?: unknown };
    if (typeof raw.id !== "string" || seen.has(raw.id)) continue;
    if (typeof raw.text !== "string" || !raw.text.trim()) continue;
    seen.add(raw.id);
    notes.push({
      id: raw.id,
      text: raw.text.trim().slice(0, NOTE_MAX_LENGTH),
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString()
    });
  }
  return notes;
}

export function makeNote(id: string, text: string, createdAt: string): QuickNote | null {
  const clean = text.trim().slice(0, NOTE_MAX_LENGTH);
  if (!clean) return null;
  return { id, text: clean, createdAt };
}
