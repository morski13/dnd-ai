"use server";
// Companions on the sheet: add from the creature library or by hand, change HP, and roll their attacks
// (logged like the character's own rolls, so they count in the session and campaign stats).
import { refresh } from "next/cache";
import { cleanCompanions, companionFrom, type Companion, type CompanionKind } from "@/lib/companions";
import { loadCharacter } from "@/lib/character-data";
import { roll, type Advantage } from "@/lib/dice";
import { liveState } from "@/lib/roll-service";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type Fail = { error: string };
const NEEDS_SQL = "Run supabase/41-companions-messages.sql in Supabase first.";

/** The creature library (SRD + added books), for "Add a companion". */
export async function findCreatures(q: string): Promise<{ name: string; cr: string | null; size: string | null; hp: number | null; ac: number | null }[]> {
  const supabase = await createClient();
  const term = q.trim().slice(0, 40);
  let query = supabase.from("srd_monsters").select("name, cr, size_type, hp, ac").order("cr_num").order("name").limit(12);
  query = term ? query.ilike("name", `%${term.replace(/[%_]/g, "")}%`) : query.lte("cr_num", 1).ilike("size_type", "%Beast%");
  const { data } = await query;
  return (data ?? []).map((m) => ({ name: m.name as string, cr: m.cr as string | null, size: m.size_type as string | null, hp: m.hp as number | null, ac: m.ac as number | null }));
}

async function save(characterId: string, change: (list: Companion[]) => Companion[]): Promise<Fail | { companions: Companion[] }> {
  refresh();
  const { supabase, character, canEdit } = await loadCharacter(characterId);
  if (!character) return { error: "Character not found." };
  if (!canEdit) return { error: "Only the player or the DM can change this character." };
  const next = cleanCompanions(change(cleanCompanions(character.companions)));
  const { error } = await supabase.from("characters").update({ companions: next }).eq("id", character.id);
  if (error) return { error: /companions/.test(error.message) ? NEEDS_SQL : error.message };
  return { companions: next };
}

export async function addCompanion(characterId: string, from: string | null, kind: CompanionKind, name: string): Promise<Fail | { companions: Companion[] }> {
  let made: Companion;
  if (from) {
    const { supabase } = await loadCharacter(characterId);
    const { data } = await supabase.from("srd_monsters").select("data").eq("name", from).maybeSingle();
    if (!data) return { error: `No “${from}” in the creature library.` };
    made = companionFrom(data.data as Record<string, unknown>, kind, name);
  } else {
    made = cleanCompanions([{ id: `cp${Date.now().toString(36)}`, name: name || "Companion", kind, ac: 12, hpMax: 10, hp: 10, attacks: [] }])[0];
  }
  return save(characterId, (list) => [...list, made]);
}

/** Replace one companion with an edited copy (HP, name, attacks, notes…). */
export async function updateCompanion(characterId: string, companion: Companion): Promise<Fail | { companions: Companion[] }> {
  return save(characterId, (list) => list.map((c) => (c.id === companion.id ? { ...companion, id: c.id } : c)));
}

export async function removeCompanion(characterId: string, companionId: string): Promise<Fail | { companions: Companion[] }> {
  return save(characterId, (list) => list.filter((c) => c.id !== companionId));
}

export type CompanionRoll = { label: string; expression: string; total: number; dice: number[]; isCrit: boolean; isFumble: boolean; part: "hit" | "damage" };

/** Roll a companion's attack (to hit) or its damage. Saved to the table log under the character. */
export async function rollCompanion(characterId: string, companionId: string, attackName: string, part: "hit" | "damage", advantage: Advantage = "normal", crit = false): Promise<Fail | CompanionRoll> {
  refresh();
  const { userId, character, canEdit } = await loadCharacter(characterId);
  if (!character || !userId) return { error: "Character not found." };
  if (!canEdit) return { error: "You can only roll for your own character." };
  const comp = cleanCompanions(character.companions).find((c) => c.id === companionId);
  const atk = comp?.attacks.find((a) => a.name === attackName);
  if (!comp || !atk) return { error: "That attack isn't on the companion any more." };
  if (part === "hit" && atk.kind !== "attack") return { error: `${atk.name} is a saving throw (DC ${atk.dc} ${atk.ability}): roll its damage.` };
  if (part === "damage" && !atk.damage) return { error: `${atk.name} has no damage.` };
  const expr = part === "hit" ? `1d20${(atk.bonus ?? 0) >= 0 ? "+" : ""}${atk.bonus ?? 0}` : atk.damage;
  let res;
  try { res = roll(expr, { advantage: part === "hit" ? advantage : "normal", critical: part === "damage" && crit }); } catch (e) { return { error: (e as Error).message }; }
  const admin = createAdminClient();
  const { session, combat } = await liveState(admin, character.campaign_id);
  const label = `${comp.name}: ${atk.name}`;
  const { error } = await admin.from("roll_events").insert({
    campaign_id: character.campaign_id, session_id: session?.id ?? null, combat_id: combat?.id ?? null, round: combat?.round ?? null,
    rolled_by: userId, character_id: character.id, roll_type: part === "hit" ? "attack" : atk.kind === "save" ? "save_dc" : "damage",
    source: label, expression: res.expression, dice: res.dice, dice_all: res.diceAll, modifier: res.modifier, total: res.total,
    advantage: part === "hit" ? advantage : "normal", is_crit: part === "hit" && res.isCrit, is_fumble: part === "hit" && res.isFumble,
    dc: atk.kind === "save" ? atk.dc ?? null : null, damage_type: part === "damage" ? atk.damage_type ?? null : null,
  });
  if (error) return { error: "Couldn't save the roll. " + error.message };
  return { label, expression: res.expression, total: res.total, dice: res.dice, isCrit: res.isCrit, isFumble: res.isFumble, part };
}
