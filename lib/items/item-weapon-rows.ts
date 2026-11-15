// Database rows → attacks for equipped homebrew items (pure, tested). Used by the sheet loader and the item card.
import type { Attack } from "../rules";
import { findBaseWeapon, readItemWeapon, type BaseWeapon, type ItemWeapon } from "./item-weapon";

export const HOMEBREW_ITEM_COLS = "id, name, kind, rarity, attunement, summary, description, based_on";
export type HomebrewItemRow = {
  id: string; name: string; kind: string; rarity: string | null; attunement: boolean;
  summary: string | null; description: string | null; based_on: string | null;
};
export type LibWeaponRow = { id: string; name: string; data: BaseWeapon["data"] };
export type EquippedRow = { name: string; srd_id?: string | null; item_id: string | null; attuned: boolean; character_id?: string };
export type LibItemRow = { id: string; kind: string; data: (BaseWeapon["data"] & { range?: { long?: number; normal?: number } }) | null };
export type GearData = { gear: EquippedRow[]; lib: LibItemRow[]; items: HomebrewItemRow[]; weapons: LibWeaponRow[] };

/** The library weapon a homebrew item works like: the one the DM picked (based_on), else by name, this campaign's rules first. */
export function baseFor(item: HomebrewItemRow, weapons: LibWeaponRow[], ruleSet?: string | null): BaseWeapon | null {
  if (item.based_on) {
    const picked = weapons.find((w) => w.id === item.based_on);
    if (picked) return picked;
  }
  const rules = ruleSet === "2014" ? "2014" : "2024";
  const mine = weapons.filter((w) => w.id.startsWith(`${rules}:`));
  return findBaseWeapon(item, mine.length ? mine : weapons);
}

/** What an equipped homebrew item can do as a weapon (null: not a weapon / nothing to roll). */
export function weaponOf(item: HomebrewItemRow, weapons: LibWeaponRow[], attuned: boolean, ruleSet?: string | null): ItemWeapon | null {
  return readItemWeapon(item, baseFor(item, weapons, ruleSet), attuned);
}

/** Every equipped homebrew weapon as an attack, named like it is in the bag. */
export function homebrewWeapons(gear: EquippedRow[], items: HomebrewItemRow[], weapons: LibWeaponRow[], ruleSet?: string | null): Attack[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const out: Attack[] = [];
  for (const g of gear) {
    const item = g.item_id ? byId.get(g.item_id) : undefined;
    if (!item) continue;
    const w = weaponOf(item, weapons, g.attuned, ruleSet);
    if (w && !out.some((a) => a.name.toLowerCase() === g.name.toLowerCase())) out.push({ ...w.attack, name: g.name });
  }
  return out;
}

/**
 * The attacks a character's equipped gear gives, on top of the sheet's own (a sheet attack with the same name wins):
 * library weapons from their table data, homebrew items from their own words.
 */
export function gearAttacks(g: GearData, existing: Attack[], ruleSet?: string | null): Attack[] {
  const out: Attack[] = [];
  const taken = (n: string) => [...existing, ...out].some((a) => a.name.toLowerCase() === n.toLowerCase());
  const byId = new Map(g.lib.map((x) => [x.id, x]));
  for (const row of g.gear) {
    if (!row.srd_id) continue;
    const w = byId.get(row.srd_id);
    const d = w?.kind === "weapon" ? w.data : null;
    if (!d?.damage || taken(row.name)) continue;
    const ranged = !!d.range?.long && !(d.props ?? []).includes("Thrown");
    out.push({
      name: row.name, kind: "weapon", damage: d.damage, damage_type: d.type?.toLowerCase(), add_mod: true,
      ability: (d.props ?? []).includes("Finesse") ? "finesse" : ranged ? "DEX" : "STR", ranged,
      ...(d.range?.long ? { range: `${d.range.normal}/${d.range.long} ft` } : {}),
      ...(!ranged && (d.props ?? []).some((p) => /two-handed|versatile/i.test(p)) ? { two_hands: true } : {}),
    });
  }
  for (const w of homebrewWeapons(g.gear, g.items, g.weapons, ruleSet)) if (!taken(w.name)) out.push(w);
  return out;
}
