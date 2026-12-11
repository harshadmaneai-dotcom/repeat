/** Wake up is logged on the Sleep page, so it never gets its own card or link. */
export function isSleepCompanion(id: string): boolean {
  return id === "wake";
}

/** Hides the wake-up record everywhere Sleep is already shown. */
export function withoutSleepCompanion<T extends { id: string }>(list: T[]): T[] {
  return list.filter((item) => !isSleepCompanion(item.id));
}

export function disciplinePath(id: string): string {
  if (id === "water") return "/water";
  if (id === "meals") return "/meals";
  if (id === "meditation") return "/meditation";
  if (id === "reading") return "/reading";
  if (id === "sleep" || id === "wake") return "/sleep";
  return `/discipline/${id}`;
}
