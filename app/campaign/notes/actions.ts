"use server";
// Session notes: turn what was said at the table into a notes page (DM only).
import { revalidatePath } from "next/cache";
import { aiProviders, chat } from "@/lib/ai/client";
import { joinPieces, newNames, notesDoc, notesPrompt, parseNotes } from "@/lib/session-notes";
import { docText, stripSecrets } from "@/lib/vault/doc";
import { vaultContext } from "@/lib/vault-data";
import { createDocIn } from "../actions";

type Fail = { error: string };
export type Made = { id: string; title: string; byAi: boolean; aiNote: string | null; offer: { kind: "npcs" | "places"; name: string; note: string }[] };

const FOLDER = "Session notes";

export async function makeNotes(input: { pieces: string[]; title: string; keepTranscript: boolean }): Promise<Fail | Made> {
  const c = await vaultContext();
  if (!c.campaign || !c.isDm) return { error: "Only the DM can make session notes." };
  const transcript = joinPieces(input.pieces ?? []);
  if (transcript.length < 20) return { error: "There's nothing to make notes from yet." };
  const title = (input.title ?? "").trim().slice(0, 120) || "Session notes";

  const [{ data: chars }, { data: entries }] = await Promise.all([
    c.supabase.from("characters").select("name").eq("campaign_id", c.campaign.id),
    c.supabase.from("vault_entries").select("title").eq("campaign_id", c.campaign.id).eq("kind", "doc").limit(400),
  ]);
  const party = (chars ?? []).map((x) => x.name as string).filter(Boolean);
  const known = (entries ?? []).map((x) => x.title as string).filter(Boolean);

  let notes = null, aiNote: string | null = null;
  if (aiProviders().length) {
    try {
      const pr = notesPrompt(transcript, { campaign: c.campaign.name, session: title, party, known });
      notes = parseNotes(await chat([{ role: "system", content: pr.system }, { role: "user", content: pr.user }], { json: true, maxTokens: 2500, timeoutMs: 90_000 }));
      if (!notes) aiNote = "The AI's answer couldn't be read, so the page holds what was said. Try again later.";
    } catch (e) { aiNote = `${(e as Error).message} The page holds what was said for now.`; }
  } else aiNote = "No AI is set up, so the page holds what was said.";

  const full = notesDoc(title, notes, transcript, input.keepTranscript || !notes);
  const pub = stripSecrets(full);

  let { data: folder } = await c.supabase.from("vault_folders").select("id").eq("campaign_id", c.campaign.id).eq("kind", "custom").eq("name", FOLDER).maybeSingle();
  if (!folder) ({ data: folder } = await c.supabase.from("vault_folders").insert({ campaign_id: c.campaign.id, kind: "custom", name: FOLDER, sort: 5 }).select("id").single());
  if (!folder) return { error: "Couldn't make the Session notes folder." };

  const { data: e, error } = await c.supabase.from("vault_entries").insert({
    campaign_id: c.campaign.id, folder_id: folder.id, kind: "doc", title, public_doc: pub, public_text: docText(pub),
  }).select("id").single();
  if (error || !e) return { error: "Couldn't save the notes. " + (error?.message ?? "") };
  await c.supabase.from("vault_docs").insert({ entry_id: e.id, campaign_id: c.campaign.id, doc: full, text: docText(full) });
  revalidatePath("/campaign");
  return { id: e.id, title, byAi: !!notes, aiNote, offer: notes ? newNames(notes, [...known, ...party]) : [] };
}

/** "Make pages" for new people and places the notes found. */
export async function makePages(items: { kind: "npcs" | "places"; name: string }[]): Promise<Fail | { made: number }> {
  let made = 0;
  for (const it of (items ?? []).slice(0, 12)) {
    const r = await createDocIn(it.kind === "places" ? "places" : "npcs", it.name);
    if ("error" in r) return made ? { made } : r;
    made++;
  }
  return { made };
}
