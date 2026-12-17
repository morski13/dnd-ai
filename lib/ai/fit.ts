// When an AI says a request is too big ("413 Request too large … Limit 8000, Requested 10542", Groq's free tier),
// shorten the text so it fits and ask again, instead of failing. Pure: used by client.ts.
import type { ChatMessage } from "./client";

/** The limit and the size the AI reported, or null when the error isn't "too large". */
export function tooLarge(status: number, raw: string): { limit: number; requested: number } | null {
  if (status !== 413 && !(status === 429 && /too large|reduce your message/i.test(raw))) return null;
  const m = raw.match(/Limit\s+(\d+),\s*Requested\s+(\d+)/i);
  return m ? { limit: Number(m[1]), requested: Number(m[2]) } : status === 413 ? { limit: 0, requested: 0 } : null;
}

const CUT = "\n\n[…skraćeno da stane…]\n\n";

/** Shortens the longest messages (from the middle, so the start and the question at the end stay) to `ratio` of the text. */
export function fitMessages(messages: ChatMessage[], ratio: number): ChatMessage[] {
  const total = messages.reduce((a, m) => a + m.content.length, 0);
  let over = Math.ceil(total - total * Math.max(0.05, Math.min(1, ratio)));
  if (over <= 0) return messages;
  const out = messages.map((m) => ({ ...m }));
  const order = out.map((m, i) => i).sort((a, b) => out[b].content.length - out[a].content.length);
  for (const i of order) {
    if (over <= 0) break;
    const s = out[i].content;
    const keep = Math.max(300, s.length - over - CUT.length);
    if (keep >= s.length) continue;
    const head = Math.floor(keep * 0.7);
    out[i].content = s.slice(0, head) + CUT + s.slice(s.length - (keep - head));
    over -= s.length - out[i].content.length;
  }
  return out;
}

/** New max_tokens and how much of the text to keep, so `limit` holds both. null = it can't fit. */
export function shrinkPlan(limit: number, requested: number, maxTokens: number): { maxTokens: number; ratio: number } | null {
  if (!limit || !requested) return { maxTokens: Math.min(maxTokens, 1200), ratio: 0.6 }; // size unknown: guess
  const answer = Math.min(maxTokens, Math.max(400, Math.floor(limit * 0.3)));
  const input = Math.max(1, requested - maxTokens);
  const room = Math.floor(limit * 0.9) - answer;
  if (room < 600) return null;
  return { maxTokens: answer, ratio: Math.min(1, room / input) };
}
