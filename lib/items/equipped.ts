// Loads what characters have equipped and turns weapons into attacks (server side, with the caller's permissions).
// Used by the sheet loader and the fight planner, so a new or changed item counts everywhere at once.
import type { SupabaseClient } from "@supabase/supabase-js";
import { HOMEBREW_ITEM_COLS, gearAttacks, type EquippedRow, type GearData, type HomebrewItemRow, type LibItemRow, type LibWeaponRow } from "./item-weapon-rows";
import type { Attack } from "../rules";

/** Equipped gear of these characters, with the library rows and homebrew texts it points at. */
export async function loadEquipped(db: SupabaseClient, characterIds: string[]): Promise<GearData> {
  if (!characterIds.length) return { gear: [], lib: [], items: [], weapons: [] };
  const { data: gear } = await db.from("character_items").select("character_id, name, srd_id, item_id, attuned")
    .in("character_id", characterIds).eq("equipped", true).or("srd_id.not.is.null,item_id.not.is.null");
  const rows = (gear ?? []) as EquippedRow[];
  const srdIds = [...new Set(rows.map((g) => g.srd_id).filter((x): x is string => !!x))];
  const itemIds = [...new Set(rows.map((g) => g.item_id).filter((x): x is string => !!x))];
  const [{ data: lib }, { data: items }, { data: weapons }] = await Promise.all([
    srdIds.length ? db.from("srd_items").select("id, kind, data").in("id", srdIds) : Promise.resolve({ data: [] }),
    itemIds.length ? db.from("campaign_items").select(HOMEBREW_ITEM_COLS).in("id", itemIds) : Promise.resolve({ data: [] }),
    itemIds.length ? db.from("srd_items").select("id, name, data").eq("kind", "weapon") : Promise.resolve({ data: [] }),
  ]);
  return { gear: rows, lib: (lib ?? []) as LibItemRow[], items: (items ?? []) as HomebrewItemRow[], weapons: (weapons ?? []) as LibWeaponRow[] };
}

/** Adds each character's equipped weapons to its attacks (in place; never saved back). */
export async function addEquippedAttacks<T extends { id: string; attacks: Attack[]; rule_set?: string | null }>(db: SupabaseClient, chars: T[]): Promise<T[]> {
  const g = await loadEquipped(db, chars.map((c) => c.id));
  for (const c of chars) {
    const mine = { ...g, gear: g.gear.filter((r) => r.character_id === c.id) };
    c.attacks = [...c.attacks, ...gearAttacks(mine, c.attacks, c.rule_set)];
  }
  return chars;
}
