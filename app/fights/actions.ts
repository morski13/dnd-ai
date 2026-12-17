"use server";
import { refresh } from "next/cache";
import { cleanTrackers } from "@/lib/fight-sheet";
// Fight planner: create, save, delete fights; search the monster library.
import { redirect } from "next/navigation";
import { requireDm, type FightData, type FightSummary } from "@/lib/fights-data";
import type { MonsterStats } from "@/lib/encounter/build";

type Fail = { error: string };

export async function createFight(): Promise<Fail | void> {
  refresh(); // other screens (stats, lists) show this change at once, not after the 30 s client cache
  const { supabase, campaignId, isDm } = await requireDm();
  if (!campaignId || !isDm) return { error: "Only the DM can plan fights." };
  const { data, error } = await supabase.from("encounters")
    .insert({ campaign_id: campaignId, name: "New fight", data: { entries: [], characterIds: null, fresh: true } })
    .select("id").single();
  if (error || !data) return { error: "Couldn't create the fight. " + (error?.message ?? "") };
  redirect(`/fights/${data.id}`);
}

export async function saveFight(id: string, name: string, data: FightData, summary: FightSummary | null): Promise<Fail | { ok: true }> {
  refresh(); // other screens (stats, lists) show this change at once, not after the 30 s client cache
  const { supabase, campaignId, isDm } = await requireDm();
  if (!campaignId || !isDm) return { error: "Only the DM can save fights." };
  // the fight sheet's counters and notes live in the same row: keep them
  const { data: prev } = await supabase.from("encounters").select("data").eq("id", id).eq("campaign_id", campaignId).maybeSingle();
  const old = (prev?.data ?? {}) as { trackers?: unknown; notes?: unknown };
  const keep = { ...(old.trackers ? { trackers: old.trackers } : {}), ...(old.notes ? { notes: old.notes } : {}) };
  const { error } = await supabase.from("encounters")
    .update({ name: name.trim() || "Untitled fight", data: { ...data, ...keep }, summary, updated_at: new Date().toISOString() })
    .eq("id", id).eq("campaign_id", campaignId);
  if (error) return { error: "Couldn't save. " + error.message };
  return { ok: true };
}

export async function deleteFight(id: string): Promise<Fail | void> {
  refresh(); // other screens (stats, lists) show this change at once, not after the 30 s client cache
  const { supabase, campaignId, isDm } = await requireDm();
  if (!campaignId || !isDm) return { error: "Only the DM can delete fights." };
  await supabase.from("encounters").delete().eq("id", id).eq("campaign_id", campaignId);
  redirect("/fights");
}

export type MonsterHit = { name: string; cr: string; xp: number; ac: number; hp: number; size_type: string };

export async function searchMonsters(query: string, maxCr: number | null): Promise<Fail | MonsterHit[]> {
  const { supabase } = await requireDm();
  let q = supabase.from("srd_monsters").select("name, cr, xp, ac, hp, size_type").order("cr_num").order("name").limit(40);
  const text = query.trim().replace(/[%_,()]/g, "");
  if (text) q = q.ilike("name", `%${text}%`);
  if (maxCr != null) q = q.lte("cr_num", maxCr);
  const { data, error } = await q;
  if (error) return { error: error.message };
  return (data ?? []) as MonsterHit[];
}

export async function getMonster(name: string): Promise<Fail | MonsterStats> {
  const { supabase } = await requireDm();
  const { data } = await supabase.from("srd_monsters").select("data").eq("name", name).maybeSingle();
  if (!data) return { error: "Monster not found." };
  const { sections: _sections, ...stats } = data.data as MonsterStats & { sections?: unknown };
  void _sections;
  return stats as MonsterStats;
}

/** The fight sheet's counters (Ćupovi 8, Legendary Resistance 3…) and the DM's notes for this fight. */
export async function saveSheetSetup(id: string, trackers: { name: string; max: number }[], notes: string): Promise<Fail | { ok: true }> {
  const { supabase, campaignId, isDm } = await requireDm();
  if (!campaignId || !isDm) return { error: "Only the DM can change this." };
  const { data: prev } = await supabase.from("encounters").select("data").eq("id", id).eq("campaign_id", campaignId).maybeSingle();
  if (!prev) return { error: "That fight is gone." };
  const data = { ...((prev.data ?? {}) as object), trackers: cleanTrackers(trackers), notes: String(notes ?? "").slice(0, 4000) };
  const { error } = await supabase.from("encounters").update({ data, updated_at: new Date().toISOString() }).eq("id", id).eq("campaign_id", campaignId);
  return error ? { error: "Couldn't save. " + error.message } : { ok: true };
}
