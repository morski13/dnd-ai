// Fight planner data (DM only).
import { notFound, redirect } from "next/navigation";
import { cleanTrackers, expandEntries, type SheetStats } from "./fight-sheet";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { CharacterForSim, MonsterStats } from "@/lib/encounter/build";
import type { SpellInfo } from "@/lib/rules";
import { spellsNamed } from "@/lib/srd-cache";
import { rollHistory, type RollRow } from "@/lib/encounter/luck";
import { addEquippedAttacks } from "@/lib/items/equipped";

export type SavedEntry = {
  id: string;
  source: "srd" | "campaign" | "custom";
  ref: string;                 // SRD name, campaign monster id, or "custom"
  stats: MonsterStats;
  count: number;
  side: "enemy" | "ally";
};
export type FightData = { entries: SavedEntry[]; characterIds: string[] | null; fresh: boolean };
export type FightSummary = { tier: string; pWin: number; pAnyDown: number; pDeath: number; avgRounds: number; xp: number };

export async function requireDm() {
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) redirect("/login");
  const { data: m } = await supabase
    .from("campaign_members").select("campaign_id, role").eq("user_id", userId)
    .order("last_active_at", { ascending: false, nullsFirst: false }).order("joined_at", { ascending: true }).limit(1).maybeSingle();
  const isDm = m?.role === "dm" || m?.role === "co_dm";
  return { supabase, userId, campaignId: (m?.campaign_id as string) ?? null, isDm };
}

export async function listFights() {
  const { supabase, campaignId, isDm } = await requireDm();
  if (!campaignId || !isDm) return { isDm: false, fights: [] };
  const { data } = await supabase.from("encounters").select("id, name, summary, updated_at")
    .eq("campaign_id", campaignId).order("updated_at", { ascending: false });
  return { isDm: true, fights: (data ?? []) as { id: string; name: string; summary: FightSummary | null; updated_at: string }[] };
}

type Db = Awaited<ReturnType<typeof createClient>>;

/** Each character's real dice so far (attacks, saves, damage), for "personal" simulations. */
export async function loadHistory(supabase: Db, campaignId: string, characterIds: string[]) {
  if (!characterIds.length) return {};
  const { data } = await supabase.from("roll_events")
    .select("character_id, roll_type, expression, dice, dice_all, total")
    .eq("campaign_id", campaignId).in("character_id", characterIds).in("roll_type", ["attack", "save", "damage"])
    .order("created_at", { ascending: false }).limit(5000);
  return rollHistory((data ?? []) as RollRow[]);
}

const CHAR_COLUMNS =
  "id, name, class_levels, ability_scores, proficiencies, spells, attacks, resources, hp_max, hp_current, ac";

export async function getFight(id: string) {
  const { supabase, campaignId, isDm } = await requireDm();
  if (!campaignId || !isDm) redirect("/");
  const [{ data: fight }, { data: chars }, { data: monsters }] = await Promise.all([
    supabase.from("encounters").select("id, name, data, summary").eq("id", id).eq("campaign_id", campaignId).maybeSingle(),
    supabase.from("characters").select(CHAR_COLUMNS).eq("campaign_id", campaignId).order("name"),
    supabase.from("monsters").select("id, name, ac, hp_max, stat_block").eq("campaign_id", campaignId).order("name"),
  ]);
  if (!fight) notFound();
  const characters = (chars ?? []).map((c) => ({
    ...c,
    class_levels: c.class_levels ?? [], ability_scores: c.ability_scores ?? {}, proficiencies: c.proficiencies ?? {},
    spells: c.spells ?? {}, attacks: c.attacks ?? [], resources: c.resources ?? [],
  })) as unknown as CharacterForSim[];
  await addEquippedAttacks(supabase, characters); // equipped weapons (library and homebrew) fight too
  const known = [...new Set(characters.flatMap((c) => c.spells?.known ?? []))];
  const { data: spells } = known.length
    ? { data: await spellsNamed(known) }
    : { data: [] };
  const data = (fight.data ?? {}) as Partial<FightData>;
  const history = await loadHistory(supabase, campaignId, characters.map((c) => c.id));
  return {
    history,
    fight: { id: fight.id as string, name: fight.name as string, data: { entries: data.entries ?? [], characterIds: data.characterIds ?? null, fresh: data.fresh ?? true } as FightData },
    characters,
    library: (spells ?? []) as SpellInfo[],
    campaignMonsters: (monsters ?? [])
      .filter((m) => Array.isArray((m.stat_block as MonsterStats | null)?.actions))
      .map((m) => ({ id: m.id as string, name: m.name as string, stats: { ...(m.stat_block as MonsterStats), name: m.name, ac: m.ac ?? (m.stat_block as MonsterStats).ac, hp: m.hp_max ?? (m.stat_block as MonsterStats).hp } })),
  };
}

/** Practice fights (any member): your own characters against library monsters, nothing saved. */
export async function getPractice() {
  const { supabase, userId, campaignId } = await requireDm();
  if (!campaignId) redirect("/");
  const { data: chars } = await supabase.from("characters").select(CHAR_COLUMNS).eq("campaign_id", campaignId).eq("owner_user_id", userId).order("name");
  const characters = (chars ?? []).map((c) => ({
    ...c,
    class_levels: c.class_levels ?? [], ability_scores: c.ability_scores ?? {}, proficiencies: c.proficiencies ?? {},
    spells: c.spells ?? {}, attacks: c.attacks ?? [], resources: c.resources ?? [],
  })) as unknown as CharacterForSim[];
  await addEquippedAttacks(supabase, characters); // equipped weapons (library and homebrew) fight too
  const known = [...new Set(characters.flatMap((c) => c.spells?.known ?? []))];
  const [{ data: spells }, history] = await Promise.all([
    known.length ? spellsNamed(known).then((data) => ({ data })) : Promise.resolve({ data: [] }),
    loadHistory(supabase, campaignId, characters.map((c) => c.id)),
  ]);
  return { characters, library: (spells ?? []) as SpellInfo[], history };
}

/** The DM's fight sheet: the saved fight with the full stat block (book text included) of every creature in it. */
export async function getFightSheet(id: string) {
  const { supabase, campaignId, isDm } = await requireDm();
  if (!campaignId || !isDm) redirect("/");
  const { data: fight } = await supabase.from("encounters").select("id, name, data").eq("id", id).eq("campaign_id", campaignId).maybeSingle();
  if (!fight) notFound();
  const d = (fight.data ?? {}) as Partial<FightData> & { trackers?: unknown; notes?: unknown };
  const entries = (d.entries ?? []) as SavedEntry[];
  const campIds = entries.filter((e) => e.source === "campaign").map((e) => e.ref);
  const srdNames = entries.filter((e) => e.source === "srd").map((e) => e.ref);
  const [{ data: camp }, { data: srd }, { data: chars }] = await Promise.all([
    campIds.length ? supabase.from("monsters").select("id, name, ac, hp_max, stat_block").in("id", campIds) : Promise.resolve({ data: [] as { id: string; name: string; ac: number; hp_max: number; stat_block: unknown }[] }),
    srdNames.length ? supabase.from("srd_monsters").select("name, data").in("name", srdNames) : Promise.resolve({ data: [] as { name: string; data: unknown }[] }),
    supabase.from("characters").select("id, name, ac, hp_max, ability_scores, proficiencies, class_levels, spells").eq("campaign_id", campaignId).order("name"),
  ]);
  const full: Record<string, SheetStats | undefined> = {};
  for (const e of entries) {
    if (e.source === "campaign") {
      const m = (camp ?? []).find((x) => x.id === e.ref);
      if (m) full[e.id] = { ...(m.stat_block as SheetStats), name: m.name, ac: m.ac, hp: m.hp_max };
    } else if (e.source === "srd") {
      const m = (srd ?? []).find((x) => x.name === e.ref);
      if (m) full[e.id] = m.data as SheetStats;
    }
  }
  const ids = d.characterIds ?? null;
  const party = (chars ?? []).filter((c) => !ids || ids.includes(c.id as string)).map((c) => {
    const ab = (c.ability_scores ?? {}) as Record<string, number>;
    const prof = (c.proficiencies ?? {}) as { skills?: string[]; expertise?: string[] };
    const lvl = ((c.class_levels ?? []) as { level: number }[]).reduce((a, x) => a + (x.level || 0), 0) || 1;
    const pb = 2 + Math.floor((lvl - 1) / 4);
    const mod = (k: string) => Math.floor(((ab[k] ?? 10) - 10) / 2);
    const perc = 10 + mod("WIS") + (prof.skills?.includes("Perception") ? pb * (prof.expertise?.includes("Perception") ? 2 : 1) : 0);
    const sp = (c.spells ?? {}) as { ability?: string };
    return { id: c.id as string, name: c.name as string, ac: (c.ac as number) ?? 10, hp: (c.hp_max as number) ?? 0, passive: perc, spellDc: sp.ability ? 8 + pb + mod(sp.ability) : null };
  });
  return {
    fight: { id: fight.id as string, name: fight.name as string },
    creatures: expandEntries(entries, full),
    trackers: cleanTrackers(d.trackers),
    notes: typeof d.notes === "string" ? d.notes.slice(0, 4000) : "",
    party,
  };
}
