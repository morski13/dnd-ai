// Session notes: from what was said at the table (a recording turned into text, or text the DM pastes)
// to a notes page in the Campaign: what happened, who the party met, where they went, loot, open threads.
// Pure: the AI call and the database live in app/campaign/notes/actions.ts.
import { doc, h, p, secret, t, ul, type DocNode } from "./vault/doc";

export type SessionNotes = {
  summary: string;
  happened: string[];
  people: { name: string; note: string }[];
  places: { name: string; note: string }[];
  loot: string[];
  threads: string[];
  quotes: string[];
};

export const MAX_TRANSCRIPT = 120_000;     // characters sent to the AI (about 2–3 hours of talk)
export const CHUNK_SECONDS = 240;           // the recorder sends one piece every 4 minutes (each piece < 1 MB)

const str = (v: unknown, max = 400) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (v: unknown, n = 20) => (Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean).slice(0, n) : []);
const named = (v: unknown, n = 20) =>
  (Array.isArray(v) ? v : [])
    .map((x) => (typeof x === "string" ? { name: str(x, 80), note: "" } : { name: str((x as { name?: unknown })?.name, 80), note: str((x as { note?: unknown })?.note, 300) }))
    .filter((x) => x.name)
    .slice(0, n);

/** Whatever the AI sent back, made safe; null when there's nothing usable. */
export function parseNotes(raw: string): SessionNotes | null {
  let o: Record<string, unknown>;
  try {
    const m = raw.match(/\{[\s\S]*\}/);
    o = JSON.parse(m ? m[0] : raw);
  } catch { return null; }
  if (!o || typeof o !== "object") return null;
  const n: SessionNotes = {
    summary: str(o.summary, 1200), happened: list(o.happened, 30), people: named(o.people), places: named(o.places),
    loot: list(o.loot), threads: list(o.threads), quotes: list(o.quotes, 6),
  };
  return n.summary || n.happened.length ? n : null;
}

/** Joins the text of the recorded pieces, without the gaps and repeats speech-to-text leaves behind. */
export function joinPieces(pieces: string[]): string {
  const out: string[] = [];
  for (const raw of pieces) {
    const s = raw.replace(/\s+/g, " ").trim();
    if (!s || /^(thank you\.?|thanks for watching!?|you)$/i.test(s)) continue; // what Whisper "hears" in silence
    if (out[out.length - 1] === s) continue;
    out.push(s);
  }
  return out.join("\n\n").slice(0, MAX_TRANSCRIPT);
}

export function notesPrompt(transcript: string, ctx: { campaign: string; session: string; party: string[]; known: string[] }): { system: string; user: string } {
  const system = [
    "You write session notes for a Dungeons & Dragons Dungeon Master.",
    "You get what was said at the table (speech-to-text, so there are mistakes, cross-talk and out-of-game chatter).",
    "Keep only what happened in the game. Ignore rules talk, snacks, phones and jokes that don't change the story.",
    "Fix names that speech-to-text got wrong when they clearly match a known name.",
    "Never invent events, names or items that aren't in the text.",
    "Answer with JSON only: {\"summary\": \"3-5 sentences\", \"happened\": [\"short events, in order\"],",
    "\"people\": [{\"name\": \"\", \"note\": \"who they are / what they did\"}], \"places\": [{\"name\": \"\", \"note\": \"\"}],",
    "\"loot\": [\"items, gold\"], \"threads\": [\"open questions, promises, hooks for next time\"], \"quotes\": [\"up to 3 memorable lines said in character\"]}",
  ].join(" ");
  const user = [
    `Campaign: ${ctx.campaign}. ${ctx.session}.`,
    ctx.party.length ? `Player characters: ${ctx.party.join(", ")}.` : "",
    ctx.known.length ? `Known names in this campaign: ${ctx.known.slice(0, 120).join(", ")}.` : "",
    "", "What was said:", transcript.slice(0, MAX_TRANSCRIPT),
  ].filter((x) => x !== "").join("\n");
  return { system, user };
}

const pair = (x: { name: string; note: string }): DocNode => p(t(x.name, ["bold"]), ...(x.note ? [` — ${x.note}`] : []));

/** The notes page. The raw transcript (if kept) goes in a DM-only block at the end. */
export function notesDoc(title: string, n: SessionNotes | null, transcript: string, keepTranscript: boolean): DocNode {
  const blocks: DocNode[] = [h(1, title)];
  if (n) {
    if (n.summary) blocks.push(p(n.summary));
    if (n.happened.length) blocks.push(h(2, "What happened"), ul(...n.happened));
    if (n.people.length) blocks.push(h(2, "People"), ...n.people.map(pair));
    if (n.places.length) blocks.push(h(2, "Places"), ...n.places.map(pair));
    if (n.loot.length) blocks.push(h(2, "Loot"), ul(...n.loot));
    if (n.threads.length) blocks.push(h(2, "Open threads"), ul(...n.threads));
    if (n.quotes.length) blocks.push(h(2, "Said at the table"), ...n.quotes.map((q) => p(t(`“${q.replace(/^["“]|["”]$/g, "")}”`, ["italic"]))));
  } else if (!keepTranscript) {
    blocks.push(p(""));
  }
  if (keepTranscript && transcript.trim()) {
    const paras = transcript.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).slice(0, 400);
    blocks.push(secret(h(3, n ? "Everything that was said (recording)" : "What was said"), ...paras.map((x) => p(x))));
  }
  return doc(...blocks);
}

/** Names in the notes that don't have a page yet (to offer "Make a page"). */
export function newNames(n: SessionNotes, known: string[]): { kind: "npcs" | "places"; name: string; note: string }[] {
  const have = new Set(known.map((k) => k.toLowerCase().trim()));
  const party = (x: { name: string }) => !have.has(x.name.toLowerCase().trim());
  return [
    ...n.people.filter(party).map((x) => ({ kind: "npcs" as const, ...x })),
    ...n.places.filter(party).map((x) => ({ kind: "places" as const, ...x })),
  ].slice(0, 12);
}
