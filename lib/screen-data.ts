// Loads the DM screen: the campaign's trackers, the party at a glance, and the session plans in story order.
import type { DocNode } from "@/lib/vault/doc";
import { vaultContext } from "@/lib/vault-data";
import { cleanTrackers, planOrder, readPlan, type ReadPlan, type Tracker } from "@/lib/screen/plan";

export type ScreenCharacter = {
  id: string; name: string; who: string | null; cls: string; hp: number; hpMax: number; temp: number; ac: number | null;
  resources: { name: string; max: number; used: number; recharge?: string }[];
};
export type ScreenPlan = { id: string; title: string; done: boolean; plan: ReadPlan };
export type ScreenData = {
  campaign: { id: string; name: string; oneShot: boolean; home: string | null } | null;
  isDm: boolean; trackers: Tracker[]; party: ScreenCharacter[]; plans: ScreenPlan[];
};

export async function getScreen(): Promise<ScreenData> {
  const { supabase, campaign, isDm } = await vaultContext();
  if (!campaign) return { campaign: null, isDm, trackers: [], party: [], plans: [] };
  const [{ data: camp }, { data: chars }, { data: folder }] = await Promise.all([
    supabase.from("campaigns").select("settings").eq("id", campaign.id).maybeSingle(),
    supabase.from("characters").select("id, name, player_name, owner_user_id, class_levels, hp_current, hp_max, temp_hp, ac, resources, profiles:owner_user_id(display_name)")
      .eq("campaign_id", campaign.id).order("name"),
    supabase.from("vault_folders").select("id").eq("campaign_id", campaign.id).eq("kind", "plans").maybeSingle(),
  ]);
  const settings = (camp?.settings ?? {}) as Record<string, unknown>;

  let plans: ScreenPlan[] = [];
  if (isDm && folder) {
    const { data: entries } = await supabase.from("vault_entries").select("id, title, status, sort, vault_docs(doc)")
      .eq("folder_id", folder.id).eq("kind", "doc").is("parent_id", null);
    type E = { id: string; title: string; status: string | null; sort: number; vault_docs: { doc: DocNode } | { doc: DocNode }[] | null };
    plans = planOrder((entries ?? []) as unknown as E[]).map((e) => {
      const d = Array.isArray(e.vault_docs) ? e.vault_docs[0]?.doc : e.vault_docs?.doc;
      return { id: e.id, title: e.title, done: e.status === "done", plan: readPlan(d) };
    });
  }

  type C = { id: string; name: string; player_name: string | null; owner_user_id: string | null; class_levels: { class: string; level: number }[] | null;
    hp_current: number | null; hp_max: number | null; temp_hp: number | null; ac: number | null; resources: ScreenCharacter["resources"] | null;
    profiles: { display_name: string } | null };
  const party: ScreenCharacter[] = ((chars ?? []) as unknown as C[]).map((c) => ({
    id: c.id, name: c.name, who: c.profiles?.display_name ?? c.player_name ?? null,
    cls: (c.class_levels ?? []).map((x) => `${x.class} ${x.level}`).join(" / "),
    hp: c.hp_current ?? c.hp_max ?? 0, hpMax: c.hp_max ?? 0, temp: c.temp_hp ?? 0, ac: c.ac,
    resources: (c.resources ?? []).map((r) => ({ name: r.name, max: r.max, used: Math.min(r.used ?? 0, r.max), recharge: r.recharge })),
  }));

  return {
    campaign: { id: campaign.id, name: campaign.name, oneShot: settings.one_shot === true, home: typeof settings.home_base === "string" ? settings.home_base : null },
    isDm, trackers: cleanTrackers(settings.trackers), party, plans,
  };
}
