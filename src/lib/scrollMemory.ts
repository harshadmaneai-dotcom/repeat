/** In-memory scroll positions per route, so Today returns to the same place. */
export const scrollPositions = new Map<string, number>();

export function rememberScroll(path: string, y: number): void {
  scrollPositions.set(path, Math.max(0, y));
}

export function savedScroll(path: string): number {
  return scrollPositions.get(path) ?? 0;
}
