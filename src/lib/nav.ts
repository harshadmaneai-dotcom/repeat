export function disciplinePath(id: string): string {
  if (id === "water") return "/water";
  if (id === "meals") return "/meals";
  if (id === "meditation") return "/meditation";
  if (id === "reading") return "/reading";
  return `/discipline/${id}`;
}
