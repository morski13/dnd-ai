// The DM's recorder sends one piece of audio every few minutes; this turns it into text.
// Nothing is stored: the audio goes to the speech-to-text service and the text comes back.
import { NextResponse, type NextRequest } from "next/server";
import { audioAi, transcribe } from "@/lib/ai/audio";
import { createClient } from "@/lib/supabase/server";

const MAX = 4 * 1024 * 1024; // Vercel takes at most 4.5 MB per request
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return fail("Log in first.", 401);
  const ai = audioAi();
  if (!ai) return fail("Speech-to-text isn't set up.", 503);

  let form: FormData;
  try { form = await req.formData(); } catch { return fail("Couldn't read the recording."); }
  const audio = form.get("audio");
  const campaignId = String(form.get("campaignId") ?? "");
  const prompt = String(form.get("names") ?? "");
  if (!(audio instanceof Blob) || !/^audio\//.test(audio.type || "audio/webm")) return fail("That isn't a recording.");
  if (audio.size > MAX) return fail("That piece is too big.");
  if (audio.size < 2000) return NextResponse.json({ text: "" }); // silence

  const { data: member } = await supabase.from("campaign_members").select("role").eq("campaign_id", campaignId).eq("user_id", userId).maybeSingle();
  if (member?.role !== "dm" && member?.role !== "co_dm") return fail("Only the DM can record.", 403);

  const type = audio.type || "audio/webm";
  const ext = /mp4|m4a|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : /wav/.test(type) ? "wav" : "webm";
  try {
    return NextResponse.json({ text: await transcribe(ai, audio, `piece.${ext}`, prompt) });
  } catch (e) {
    return fail((e as Error).message, 502);
  }
}
