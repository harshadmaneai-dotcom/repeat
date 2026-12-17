/**
 * Turns a kivo:// link from a notification into an in-app path.
 * Examples:
 *   kivo://open?path=%2Fdiscipline%2Fwork   -> /discipline/work
 *   kivo://open?path=%2Fsleep               -> /sleep
 *   kivo://meditation/session               -> /meditation
 */
export function pathFromKivoUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "kivo:") return null;
    if (parsed.hostname === "meditation") return "/meditation";
    if (parsed.hostname !== "open") return null;
    const path = parsed.searchParams.get("path") ?? "/";
    if (!path.startsWith("/") || path.startsWith("//")) return null;
    return path;
  } catch {
    return null;
  }
}
