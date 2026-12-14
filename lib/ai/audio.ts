// Speech to text for session notes. Server only (reads secret keys).
// Uses AI_AUDIO_BASE_URL / AI_AUDIO_API_KEY / AI_AUDIO_MODEL when set; otherwise the first chat AI that can also
// hear (Groq → whisper-large-v3-turbo, free; OpenAI → whisper-1). None → recording is off and the DM pastes text.
import { readProviders } from "./providers";

export type AudioAi = { base: string; key: string; model: string; name: string };

export function audioAi(env: Record<string, string | undefined> = process.env): AudioAi | null {
  const base = env.AI_AUDIO_BASE_URL?.trim();
  if (base) return { base: base.replace(/\/+$/, ""), key: env.AI_AUDIO_API_KEY?.trim() ?? "", model: env.AI_AUDIO_MODEL?.trim() || "whisper-large-v3-turbo", name: "speech-to-text" };
  for (const p of readProviders(env)) {
    if (/groq\.com/i.test(p.host)) return { base: p.base.replace(/\/+$/, ""), key: p.key, model: "whisper-large-v3-turbo", name: "Groq Whisper" };
    if (/api\.openai\.com/i.test(p.host)) return { base: p.base.replace(/\/+$/, ""), key: p.key, model: "whisper-1", name: "OpenAI Whisper" };
  }
  return null;
}

export async function transcribe(ai: AudioAi, audio: Blob, filename: string, prompt?: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", ai.model);
  form.append("response_format", "json");
  if (prompt) form.append("prompt", prompt.slice(0, 800)); // names to spell right
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  try {
    const r = await fetch(`${ai.base}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${ai.key}` }, body: form, signal: ctrl.signal });
    if (r.status === 429) throw new Error("The speech-to-text service is out of free uses for now. Try again in a few minutes.");
    if (!r.ok) throw new Error(`Speech-to-text didn't work (${r.status}).`);
    const j = (await r.json()) as { text?: string };
    return (j.text ?? "").trim();
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error("Speech-to-text took too long.");
    throw e;
  } finally { clearTimeout(timer); }
}
