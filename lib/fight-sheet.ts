// The DM's fight sheet: every creature of a saved fight on one screen, ready to run at the table.
// Pure: turns stat blocks (structured actions + the book text in `sections`) into roll buttons and counters.
import type { MonsterAction, MonsterStats } from "./encounter/build";

export type Sections = Record<string, string[]>;
export type SheetStats = MonsterStats & {
  sections?: Sections; speed?: string; senses?: string; skills?: string; languages?: string;
  vulnerabilities?: string; hp_dice?: string; notes?: string;
};
export type Tracker = { name: string; max: number };
export type SheetCreature = { key: string; name: string; side: "enemy" | "ally"; stats: SheetStats };

export type Roll = { label: string; expression: string; kind: "hit" | "damage" | "save" | "check" | "init" | "recharge" };
export type SheetLine = {
  section: string;   // "Traits", "Actions", "Bonus Actions", "Reactions", "Legendary Actions"…
  title: string;     // "Suva šaka"
  text: string;      // the rest of the line
  rolls: Roll[];
  dc: { ability: string; dc: number } | null;
  recharge: number | null; // Recharge 5–6 → 5
  uses: number | null;     // (2/dan), (3/Day), 1/dan → counter pips
};

const ORDER = ["Traits", "Actions", "Bonus Actions", "Reactions", "Legendary Actions", "Lair Actions"];
export const ABIL = ["STR", "DEX", "CON", "INT", "WIS", "CHA"] as const;
const SAVE_WORD: Record<string, string> = { strength: "STR", dexterity: "DEX", constitution: "CON", intelligence: "INT", wisdom: "WIS", charisma: "CHA", snaga: "STR", spretnost: "DEX", konstitucija: "CON", inteligencija: "INT", mudrost: "WIS", harizma: "CHA" };

const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const clean = (s: string) => s.replace(/\s+/g, "").replace(/−/g, "-");
const key = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Saved fight entries (count 3 → three creatures) with the fullest stat block we have for each. */
export function expandEntries(entries: { id: string; count: number; side: "enemy" | "ally"; stats: MonsterStats }[], full: Record<string, SheetStats | undefined>): SheetCreature[] {
  const out: SheetCreature[] = [];
  for (const e of entries) {
    const stats: SheetStats = { ...(full[e.id] ?? {}), ...e.stats, sections: full[e.id]?.sections ?? (e.stats as SheetStats).sections };
    const n = Math.max(1, Math.min(20, e.count || 1));
    for (let i = 0; i < n; i++) out.push({ key: `${e.id}#${i}`, name: n > 1 ? `${stats.name} ${i + 1}` : stats.name, side: e.side, stats });
  }
  return out;
}

/** "(2/dan)", "(3/Day)", "1/dan svaka" → 2, 3, 1. Recharge and at-will aren't counters. */
export function usesIn(s: string): number | null {
  const m = s.match(/\b(\d)\s*\/\s*(dan|day|danu|long rest|dugi odmor)\b/i);
  return m ? Number(m[1]) : null;
}

/** One line of the book text → what the sheet can roll for it. */
export function readLine(section: string, line: string, actions: MonsterAction[]): SheetLine {
  const dot = line.search(/\.\s/);
  const title = (dot > 0 && dot < 70 ? line.slice(0, dot) : line).trim();
  const text = dot > 0 && dot < 70 ? line.slice(dot + 1).trim() : "";
  const k = key(title);
  const act = actions.find((a) => key(a.name) === k) ?? actions.find((a) => k && (key(a.name).startsWith(k) || k.startsWith(key(a.name))) && key(a.name).length > 2);
  const rolls: Roll[] = [];
  let dc: SheetLine["dc"] = null;

  // attack bonus: structured first, then "Attack Roll: +5" / "Spell Attack: +7" / "napad: +6"
  const bonus = act?.kind === "attack" && act.bonus != null ? act.bonus
    : (() => { const m = text.match(/attack(?:\s+roll)?:\s*([+-−]\s*\d+)/i) ?? text.match(/napad[a-z]*:\s*([+-−]\s*\d+)/i); return m ? Number(clean(m[1])) : null; })();
  if (bonus != null && (act?.kind === "attack" || !act)) rolls.push({ label: "Napad", expression: `1d20${sign(bonus)}`, kind: "hit" });

  // damage: structured, else every "(XdY + Z)" in the text (main hit + extra dice)
  const dmg = act?.damage && act.kind !== "heal" ? act.damage
    : [...text.matchAll(/\((\d+d\d+(?:\s*[+-−]\s*\d+)?)\)/g)].map((m) => clean(m[1])).join("+");
  if (dmg && act?.kind !== "multiattack") rolls.push({ label: act?.kind === "save" ? "Šteta" : "Šteta", expression: clean(dmg), kind: "damage" });
  if (act?.kind === "heal" && act.damage) rolls.push({ label: "Leči", expression: clean(act.damage), kind: "damage" });

  // save DC: structured, else "Constitution Saving Throw: DC 15" / "Wis DC 13" / "DC 14"
  if (act?.kind === "save" && act.dc) dc = { ability: act.save_ability ?? "", dc: act.dc };
  else {
    const m = text.match(/(strength|dexterity|constitution|intelligence|wisdom|charisma|str|dex|con|int|wis|cha)\w*\s+(?:saving throw:?\s*)?DC\s*(\d+)/i);
    if (m) dc = { ability: SAVE_WORD[m[1].toLowerCase()] ?? m[1].toUpperCase().slice(0, 3), dc: Number(m[2]) };
  }
  const rm = `${title} ${text}`.match(/recharge\s*(\d)/i);
  const recharge = act?.recharge ?? (rm ? Number(rm[1]) : null);
  if (recharge) rolls.push({ label: `Recharge ${recharge}–6`, expression: "1d6", kind: "recharge" });
  return { section, title, text, rolls, dc, recharge, uses: usesIn(`${title} ${text}`) };
}

/** Every line of the stat block, in the usual order. Without book text, the structured actions are shown. */
export function sheetLines(s: SheetStats): SheetLine[] {
  const actions = [...(s.actions ?? []), ...(s.bonus_actions ?? [])];
  const sec = s.sections ?? {};
  const names = Object.keys(sec).sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
  const lines = names.flatMap((n) => (sec[n] ?? []).filter((l) => l && l.length > 3).map((l) => readLine(n, l, actions)));
  if (lines.length) return lines;
  const one = (n: string, a: MonsterAction) => readLine(n, `${a.name}. ${a.kind === "attack" ? `Attack: ${sign(a.bonus ?? 0)}. Hit: (${a.damage ?? ""}) ${a.damage_type ?? ""}` : a.kind === "save" ? `${a.save_ability ?? ""} DC ${a.dc ?? ""}. (${a.damage ?? ""})` : ""}`, actions);
  return [...(s.actions ?? []).map((a) => one("Actions", a)), ...(s.bonus_actions ?? []).map((a) => one("Bonus Actions", a))];
}

/** Saving throw bonus for each ability. */
export function saves(s: SheetStats): { ability: string; mod: number; save: number }[] {
  return ABIL.map((a) => ({ ability: a, mod: s.abilities?.[a]?.mod ?? 0, save: s.abilities?.[a]?.save ?? s.abilities?.[a]?.mod ?? 0 }));
}

export const SECTION_LABEL: Record<string, string> = {
  Traits: "Osobine", Actions: "Akcije", "Bonus Actions": "Bonus akcije", Reactions: "Reakcije", "Legendary Actions": "Legendarne akcije", "Lair Actions": "Akcije jazbine",
};

/** HP after damage/heal, with temporary HP soaking damage first. */
export function applyHp(cur: { hp: number; temp: number }, max: number, amount: number, kind: "damage" | "heal" | "temp"): { hp: number; temp: number } {
  const n = Math.max(0, Math.floor(amount));
  if (kind === "temp") return { hp: cur.hp, temp: Math.max(cur.temp, n) };
  if (kind === "heal") return { hp: Math.min(max, cur.hp + n), temp: cur.temp };
  const soak = Math.min(cur.temp, n);
  return { hp: Math.max(0, cur.hp - (n - soak)), temp: cur.temp - soak };
}

export function cleanTrackers(v: unknown): Tracker[] {
  return (Array.isArray(v) ? v : [])
    .map((t) => ({ name: String((t as Tracker)?.name ?? "").trim().slice(0, 60), max: Math.max(1, Math.min(99, Math.round(Number((t as Tracker)?.max) || 1))) }))
    .filter((t) => t.name)
    .slice(0, 12);
}
