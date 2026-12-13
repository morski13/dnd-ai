// The DM screen reads a session plan into what you need at the table: its parts, the text to read aloud,
// the checks (anything with a DC) and the rest as short notes. Plain functions, safe on server and client.
import type { DocNode } from "../vault/doc";

export type PlanPart = { heading: string; readAloud: string[]; checks: string[]; notes: string[] };
export type ReadPlan = { intro: string[]; parts: PlanPart[] };

// "Pročitajte:", "Read aloud:", "Read:", "Boxed text:", "Read aloud (if someone is with Milica):"…
const READ = /^\s*(?:pročitajte|pročitaj|procitajte|read(?:\s+aloud)?|boxed\s+text|naglas)\b[^:]{0,60}:\s*/i;
const CHECK = /\bDC\s*\d+/;

function text(n: DocNode): string {
  if (n.type === "text") return n.text ?? "";
  if (n.type === "hardBreak") return "\n";
  return (n.content ?? []).map(text).join("");
}

/** Splits a plan at its level-2 headings (a level-1 heading is the title). Secret blocks are read too: this is the DM's screen. */
export function readPlan(doc: DocNode | null | undefined): ReadPlan {
  const out: ReadPlan = { intro: [], parts: [] };
  let part: PlanPart | null = null;
  const add = (line: string, inList: boolean) => {
    const t = line.trim();
    if (!t) return;
    const m = t.match(READ);
    const target = part ?? null;
    if (m) {
      const said = t.slice(m[0].length).trim();
      if (target) target.readAloud.push(said); else out.intro.push(said);
      return;
    }
    if (!target) { out.intro.push(t); return; }
    if (CHECK.test(t)) target.checks.push(t);
    else target.notes.push(inList ? t : t);
  };
  const walk = (n: DocNode, inList: boolean) => {
    if (n.type === "heading") {
      const level = Number(n.attrs?.level ?? 1);
      const h = text(n).trim();
      if (level === 1) return;
      if (level === 2 || !part) { part = { heading: h, readAloud: [], checks: [], notes: [] }; out.parts.push(part); return; }
      (part as PlanPart).notes.push(h.toUpperCase());
      return;
    }
    if (n.type === "paragraph") { add(text(n), inList); return; }
    if (n.type === "listItem") { for (const c of n.content ?? []) walk(c, true); return; }
    for (const c of n.content ?? []) walk(c, inList || n.type === "bulletList" || n.type === "orderedList");
  };
  walk(doc ?? { type: "doc" }, false);
  return out;
}

// ------------------------------------------------------------------ trackers (Strah sela, a doom clock, a countdown…)
export type Tracker = { id: string; name: string; value: number; max: number; note?: string };

export function cleanTrackers(raw: unknown): Tracker[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 12).flatMap((t, i) => {
    if (!t || typeof t !== "object") return [];
    const o = t as Record<string, unknown>;
    const name = String(o.name ?? "").trim().slice(0, 40);
    if (!name) return [];
    const max = Math.max(1, Math.min(100, Math.round(Number(o.max) || 10)));
    const value = Math.max(0, Math.min(max, Math.round(Number(o.value) || 0)));
    const note = typeof o.note === "string" && o.note.trim() ? o.note.trim().slice(0, 300) : undefined;
    return [{ id: String(o.id ?? `t${i}`).slice(0, 40), name, value, max, ...(note ? { note } : {}) }];
  });
}

/** Plans in story order: "0 · Overview", "1 · Arrival", "2 · First night"… then the rest by their own order. */
export function planOrder<T extends { title: string; sort?: number }>(plans: T[]): T[] {
  const num = (t: string) => { const m = t.match(/^\s*(?:session|part|act|deo|dio)?\s*(\d+)/i); return m ? Number(m[1]) : null; };
  return [...plans].sort((a, b) => {
    const x = num(a.title), y = num(b.title);
    if (x != null && y != null && x !== y) return x - y;
    if ((x == null) !== (y == null)) return x == null ? 1 : -1;
    return (a.sort ?? 0) - (b.sort ?? 0) || a.title.localeCompare(b.title);
  });
}
