// Character sheets kept on the device, so a sheet opens with no signal. Runs in the browser only.
// Each time a sheet opens online, a copy of what the page got from the server is saved here (the newest 6).
// The offline page (app/offline) draws the sheet from that copy; rolls then go to the offline queue as before.

export type SheetSnapshot = { id: string; name: string; savedAt: string; props: Record<string, unknown>; sheetStyle: unknown };

const INDEX = "offline-sheets";
const KEY = (id: string) => `offline-sheet:${id}`;
const KEEP = 6;

const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };

export function listSheets(): { id: string; name: string; savedAt: string }[] {
  return read<{ id: string; name: string; savedAt: string }[]>(INDEX) ?? [];
}

export function loadSheet(id: string): SheetSnapshot | null {
  return read<SheetSnapshot>(KEY(id));
}

/** Saves the copy (newest first). If the phone is full, the oldest copies go first; it never throws. */
export function saveSheet(snap: SheetSnapshot) {
  try {
    let list = [{ id: snap.id, name: snap.name, savedAt: snap.savedAt }, ...listSheets().filter((s) => s.id !== snap.id)];
    for (const old of list.slice(KEEP)) localStorage.removeItem(KEY(old.id));
    list = list.slice(0, KEEP);
    const body = JSON.stringify(snap);
    for (;;) {
      try { localStorage.setItem(KEY(snap.id), body); break; } catch {
        const drop = list.length > 1 ? list.pop()! : null; // storage full: make room
        if (!drop) return;
        localStorage.removeItem(KEY(drop.id));
      }
    }
    localStorage.setItem(INDEX, JSON.stringify(list));
  } catch { /* private mode or no storage: the sheet just won't open offline */ }
}

/** "/characters/<uuid>" → the uuid (what the offline page was opened in place of). */
export function sheetIdFromPath(path: string): string | null {
  return path.match(/^\/characters\/([0-9a-f-]{36})(?:\/|$)/i)?.[1] ?? null;
}
