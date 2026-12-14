"use server";
import { refresh } from "next/cache";
import { vaultContext } from "@/lib/vault-data";

type Fail = { error: string };

export async function sendMessage(to: string, body: string): Promise<Fail | { id: string; at: string }> {
  refresh();
  const { supabase, userId, campaign } = await vaultContext();
  if (!campaign || !userId) return { error: "Open a campaign first." };
  const text = body.trim().slice(0, 2000);
  if (!text) return { error: "Write something first." };
  const { data, error } = await supabase.from("messages").insert({ campaign_id: campaign.id, to_user: to, body: text }).select("id, created_at").single();
  if (error || !data) return { error: error ? (/messages/.test(error.message) && /exist|schema/.test(error.message) ? "Run supabase/41-companions-messages.sql in Supabase first." : "Couldn't send. Is that person still in the campaign?") : "Couldn't send." };
  return { id: data.id as string, at: data.created_at as string };
}

/** Everything this person sent you in the open campaign counts as read. */
export async function markRead(from: string): Promise<void> {
  const { supabase, userId, campaign } = await vaultContext();
  if (!campaign || !userId) return;
  await supabase.from("messages").update({ read_at: new Date().toISOString() }).eq("campaign_id", campaign.id).eq("from_user", from).eq("to_user", userId).is("read_at", null);
}

export async function unsend(id: string): Promise<Fail | { ok: true }> {
  refresh();
  const { supabase } = await vaultContext();
  const { error } = await supabase.from("messages").delete().eq("id", id);
  return error ? { error: error.message } : { ok: true };
}
