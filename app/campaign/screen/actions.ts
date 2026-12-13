"use server";
// The DM screen's quick changes: trackers, a character's HP, and uses of a resource (Dah, Rage, spell slots…).
import { refresh } from "next/cache";
import { cleanTrackers, type Tracker } from "@/lib/screen/plan";
import { vaultContext } from "@/lib/vault-data";

type Fail = { error: string };

async function dm() {
  const ctx = await vaultContext();
  if (!ctx.campaign || !ctx.isDm) return null;
  return ctx as typeof ctx & { campaign: { id: string; name: string } };
}

export async function saveTrackers(trackers: Tracker[]): Promise<Fail | { trackers: Tracker[] }> {
  refresh();
  const c = await dm();
  if (!c) return { error: "Only the DM can change trackers." };
  const { data: camp, error: readError } = await c.supabase.from("campaigns").select("settings").eq("id", c.campaign.id).maybeSingle();
  if (readError || !camp) return { error: "Only the DM who made the campaign can change trackers." };
  const clean = cleanTrackers(trackers);
  const { error } = await c.supabase.from("campaigns").update({ settings: { ...((camp.settings ?? {}) as Record<string, unknown>), trackers: clean } }).eq("id", c.campaign.id);
  return error ? { error: error.message } : { trackers: clean };
}

/** Out of a fight: nudge a character's HP up or down (0…max). In a fight, use Session mode. */
export async function nudgeHp(characterId: string, delta: number): Promise<Fail | { hp: number }> {
  refresh();
  const c = await dm();
  if (!c) return { error: "Only the DM can do that here." };
  const { data: ch } = await c.supabase.from("characters").select("hp_current, hp_max").eq("id", characterId).eq("campaign_id", c.campaign.id).maybeSingle();
  if (!ch) return { error: "Character not found." };
  const max = ch.hp_max ?? 0;
  const hp = Math.max(0, Math.min(max, (ch.hp_current ?? max) + Math.round(delta)));
  const { error } = await c.supabase.from("characters").update({ hp_current: hp }).eq("id", characterId);
  return error ? { error: error.message } : { hp };
}

/** Sets how many uses of a resource are spent (by its name, so a changed sheet can't shift the wrong one). */
export async function setUses(characterId: string, name: string, used: number): Promise<Fail | { used: number }> {
  refresh();
  const c = await dm();
  if (!c) return { error: "Only the DM can do that here." };
  const { data: ch } = await c.supabase.from("characters").select("resources").eq("id", characterId).eq("campaign_id", c.campaign.id).maybeSingle();
  const list = (ch?.resources ?? []) as { name: string; max: number; used?: number }[];
  const i = list.findIndex((r) => r.name === name);
  if (i < 0) return { error: "That resource isn't on the sheet any more." };
  const u = Math.max(0, Math.min(list[i].max, Math.round(used)));
  const { error } = await c.supabase.from("characters").update({ resources: list.map((r, k) => (k === i ? { ...r, used: u } : r)) }).eq("id", characterId);
  return error ? { error: error.message } : { used: u };
}
