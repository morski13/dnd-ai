// Companions: a pet, familiar, beast companion, steed, sidekick or summon that belongs to a character.
// Stored on the character (characters.companions), so the owner and the DM can change them like the rest of the sheet.
// Plain functions, safe on server and client.

export const COMPANION_KINDS = ["Pet", "Familiar", "Beast companion", "Steed", "Sidekick", "Summon"] as const;
export type CompanionKind = (typeof COMPANION_KINDS)[number];

export type CompanionAttack = {
  name: string;
  kind: "attack" | "save";
  bonus?: number;                 // attack: to hit
  dc?: number; ability?: string;  // save: DC and ability
  damage: string;                 // "2d6+4" ("" = no damage)
  damage_type?: string;
};
export type Companion = {
  id: string; name: string; kind: CompanionKind; from?: string | null; // the library creature it's based on
  ac: number; hp: number; hpMax: number; speed?: string; attacks: CompanionAttack[]; notes?: string;
};

const DICE = /^\s*\d{0,2}d\d{1,3}(\s*[+-]\s*(\d{0,2}d\d{1,3}|\d{1,3}))*\s*$|^\s*\d{1,3}\s*$/i;
const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const int = (v: unknown, lo: number, hi: number, d: number) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };

/** Whatever was stored or sent, made safe (up to 6 companions, 8 attacks each). Bad dice are dropped, not saved. */
export function cleanCompanions(raw: unknown): Companion[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6).flatMap((r, i) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    const name = str(o.name, 40);
    if (!name) return [];
    const hpMax = int(o.hpMax, 1, 999, 10);
    const attacks = (Array.isArray(o.attacks) ? o.attacks : []).slice(0, 8).flatMap((a): CompanionAttack[] => {
      if (!a || typeof a !== "object") return [];
      const x = a as Record<string, unknown>;
      const an = str(x.name, 40);
      const damage = str(x.damage, 30).replace(/\s+/g, "");
      if (!an || (damage && !DICE.test(damage))) return [];
      const type = str(x.damage_type, 20).toLowerCase() || undefined;
      return x.kind === "save"
        ? [{ name: an, kind: "save", dc: int(x.dc, 5, 30, 12), ability: str(x.ability, 3).toUpperCase() || "DEX", damage, ...(type ? { damage_type: type } : {}) }]
        : [{ name: an, kind: "attack", bonus: int(x.bonus, -5, 20, 4), damage, ...(type ? { damage_type: type } : {}) }];
    });
    const kind = (COMPANION_KINDS as readonly string[]).includes(String(o.kind)) ? (o.kind as CompanionKind) : "Pet";
    const notes = str(o.notes, 500);
    return [{
      id: str(o.id, 40) || `cp${i}`, name, kind, from: str(o.from, 60) || null,
      ac: int(o.ac, 1, 30, 12), hpMax, hp: int(o.hp ?? hpMax, 0, hpMax, hpMax), speed: str(o.speed, 60) || undefined,
      attacks, ...(notes ? { notes } : {}),
    }];
  });
}

/** A library creature (SRD stat block from srd_monsters.data) → a companion. */
export function companionFrom(data: Record<string, unknown>, kind: CompanionKind = "Pet", name?: string): Companion {
  const actions = (Array.isArray(data.actions) ? data.actions : []) as Record<string, unknown>[];
  const attacks: CompanionAttack[] = actions.filter((a) => (a.kind === "attack" || a.kind === "save") && a.damage).map((a) => ({
    name: String(a.name).replace(/\s*\(Recharge[^)]*\)/i, ""), kind: a.kind === "save" ? "save" : "attack",
    ...(a.kind === "save" ? { dc: Number(a.dc) || 12, ability: String(a.save_ability ?? "DEX") } : { bonus: Number(a.bonus) || 0 }),
    damage: String(a.damage), ...(a.damage_type ? { damage_type: String(a.damage_type) } : {}),
  }));
  const hp = Number(data.hp) || 10;
  return cleanCompanions([{
    id: `cp${Date.now().toString(36)}`, name: name?.trim() || String(data.name ?? "Companion"), kind, from: String(data.name ?? ""),
    ac: Number(data.ac) || 12, hpMax: hp, hp, speed: typeof data.speed === "string" ? data.speed : undefined, attacks,
  }])[0];
}

/** "Bite +5 · 1d8+3 piercing" */
export function attackLine(a: CompanionAttack): string {
  const hit = a.kind === "save" ? `DC ${a.dc} ${a.ability}` : `${(a.bonus ?? 0) >= 0 ? "+" : ""}${a.bonus ?? 0}`;
  return `${a.name} ${hit}${a.damage ? ` · ${a.damage}${a.damage_type ? ` ${a.damage_type}` : ""}` : ""}`;
}
