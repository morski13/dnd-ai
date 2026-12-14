// Private messages in the open campaign: who you can write to, and your conversations with each of them.
// The database only ever returns messages you sent or received (supabase/41-companions-messages.sql).
import { vaultContext } from "@/lib/vault-data";

export type Person = { id: string; name: string; role: "dm" | "co_dm" | "player"; characters: string[]; unread: number; last: { body: string; at: string; mine: boolean } | null };
export type Message = { id: string; from: string; to: string; body: string; at: string; read: boolean };
export type Inbox = { campaign: { id: string; name: string } | null; me: string | null; people: Person[]; messages: Message[]; missing: boolean };

export async function getInbox(): Promise<Inbox> {
  const { supabase, userId, campaign } = await vaultContext();
  if (!campaign) return { campaign: null, me: userId, people: [], messages: [], missing: false };
  const [{ data: members }, { data: chars }, msgs] = await Promise.all([
    supabase.from("campaign_members").select("user_id, role, profiles(display_name)").eq("campaign_id", campaign.id),
    supabase.from("characters").select("name, owner_user_id").eq("campaign_id", campaign.id).not("owner_user_id", "is", null),
    supabase.from("messages").select("id, from_user, to_user, body, read_at, created_at").eq("campaign_id", campaign.id)
      .order("created_at", { ascending: false }).limit(300),
  ]);
  const messages: Message[] = ((msgs.data ?? []) as { id: string; from_user: string; to_user: string; body: string; read_at: string | null; created_at: string }[])
    .map((m) => ({ id: m.id, from: m.from_user, to: m.to_user, body: m.body, at: m.created_at, read: !!m.read_at })).reverse();
  type M = { user_id: string; role: Person["role"]; profiles: { display_name: string } | null };
  const people: Person[] = ((members ?? []) as unknown as M[]).filter((m) => m.user_id !== userId).map((m) => {
    const theirs = messages.filter((x) => x.from === m.user_id || x.to === m.user_id);
    const last = theirs[theirs.length - 1];
    return {
      id: m.user_id, name: m.profiles?.display_name ?? "Player", role: m.role,
      characters: (chars ?? []).filter((c) => c.owner_user_id === m.user_id).map((c) => c.name as string),
      unread: theirs.filter((x) => x.from === m.user_id && !x.read).length,
      last: last ? { body: last.body, at: last.at, mine: last.from === userId } : null,
    };
  }).sort((a, b) => Number(b.role !== "player") - Number(a.role !== "player") || (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || a.name.localeCompare(b.name));
  return { campaign, me: userId, people, messages, missing: !!msgs.error && /messages/.test(msgs.error.message) };
}

/** Unread messages in the open campaign (for the Home row). 0 if the SQL file isn't run yet. */
export async function unreadCount(supabase: Awaited<ReturnType<typeof vaultContext>>["supabase"], campaignId: string, userId: string): Promise<number> {
  const { count, error } = await supabase.from("messages").select("id", { count: "exact", head: true })
    .eq("campaign_id", campaignId).eq("to_user", userId).is("read_at", null);
  return error ? 0 : count ?? 0;
}
