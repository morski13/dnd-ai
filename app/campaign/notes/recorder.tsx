"use client";
// The recorder: records in pieces of a few minutes, sends each piece to speech-to-text as soon as it's done
// (so a long session never becomes one huge upload), and keeps the text on this device until the notes are made.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CHUNK_SECONDS } from "@/lib/session-notes";
import { makeNotes, makePages, type Made } from "./actions";

const pickType = () => {
  if (typeof MediaRecorder === "undefined") return null;
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) if (MediaRecorder.isTypeSupported(t)) return t;
  return "";
};
const clock = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function NotesRecorder({ campaignId, defaultTitle, canRecord, aiReady, names }: { campaignId: string; defaultTitle: string; canRecord: boolean; aiReady: boolean; names: string }) {
  const key = `session-notes-draft:${campaignId}`;
  const [text, setText] = useState("");
  const [title, setTitle] = useState(defaultTitle);
  const [rec, setRec] = useState(false);
  const [secs, setSecs] = useState(0);
  const [waiting, setWaiting] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState(false);
  const [made, setMade] = useState<Made | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [pagesNote, setPagesNote] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const live = useRef<{ stream: MediaStream; on: boolean; rec: MediaRecorder | null; timer: number; lock: { release: () => Promise<void> } | null } | null>(null);

  // the draft survives a reload or a dead battery
  useEffect(() => { try { const d = localStorage.getItem(key); if (d) setText(d); /* eslint-disable-line react-hooks/set-state-in-effect -- read once from this device */ } catch { /* private mode */ } }, [key]);
  useEffect(() => { try { if (text) localStorage.setItem(key, text); else localStorage.removeItem(key); } catch { /* full */ } }, [key, text]);
  useEffect(() => () => stop(), []);

  const send = async (blob: Blob) => {
    if (blob.size < 2000) return;
    setWaiting((w) => w + 1);
    try {
      const f = new FormData();
      f.append("audio", blob, "piece"); f.append("campaignId", campaignId); f.append("names", names);
      const r = await fetch("/api/notes/transcribe", { method: "POST", body: f });
      const j = await r.json().catch(() => ({ error: "No answer from the server." }));
      if (j.error) setError(j.error);
      else if (j.text) setText((t) => (t ? `${t}\n\n${j.text}` : j.text));
    } catch { setError("A piece couldn't be sent (no internet?). Keep going: the next ones will try again."); }
    setWaiting((w) => w - 1);
  };

  const piece = () => {
    const l = live.current;
    if (!l?.on) return;
    const type = pickType() ?? "";
    const r = new MediaRecorder(l.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24_000 });
    const parts: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { void send(new Blob(parts, { type: r.mimeType || type || "audio/webm" })); if (live.current?.on) piece(); };
    r.start();
    l.rec = r;
    window.setTimeout(() => { if (r.state === "recording") r.stop(); }, CHUNK_SECONDS * 1000);
  };

  async function start() {
    setError(null);
    if (pickType() === null || !navigator.mediaDevices?.getUserMedia) { setError("This browser can't record. Try Chrome, or type what happened below."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
      const lock = await nav.wakeLock?.request("screen").catch(() => null) ?? null;
      const begun = Date.now() - secs * 1000;
      const timer = window.setInterval(() => setSecs(Math.round((Date.now() - begun) / 1000)), 1000);
      live.current = { stream, on: true, rec: null, timer, lock };
      setRec(true);
      piece();
    } catch { setError("The microphone is blocked. Allow it in the browser's settings for this site."); }
  }

  function stop() {
    const l = live.current;
    if (!l) return;
    l.on = false;
    if (l.rec?.state === "recording") l.rec.stop(); // sends the last piece
    window.clearInterval(l.timer);
    void l.lock?.release().catch(() => undefined);
    window.setTimeout(() => l.stream.getTracks().forEach((t) => t.stop()), 300);
    live.current = null;
    setRec(false);
  }

  async function finish() {
    setBusy(true); setError(null);
    const r = await makeNotes({ pieces: [text], title, keepTranscript: keep });
    setBusy(false);
    if ("error" in r) { setError(r.error); return; }
    setMade(r); setPick(new Set(r.offer.map((o) => o.name)));
    setText(""); setSecs(0);
  }

  if (made) {
    return (
      <section className="animate-rise mt-6 rounded-2xl border border-accent-line bg-accent-surface p-5">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-accent">Saved in Campaign · Session notes</p>
        <p className="mt-1 font-heading text-2xl font-bold">{made.title}</p>
        {made.aiNote && <p className="mt-2 text-sm text-soft">{made.aiNote}</p>}
        <p className="mt-2 text-sm text-soft">Only you can see it until you share it with the players on its page.</p>
        <Link href={`/campaign/e/${made.id}`} className="mt-4 inline-flex h-11 items-center rounded-xl bg-accent px-5 text-sm font-bold text-accent-text">Open the notes</Link>
        {made.offer.length > 0 && (
          <div className="mt-5 border-t border-accent-line pt-4">
            <p className="font-semibold">New in your world</p>
            <p className="text-sm text-muted">Make a page for each (in NPCs or Places)?</p>
            <ul className="mt-2 flex flex-col gap-1">
              {made.offer.map((o) => (
                <li key={o.kind + o.name}>
                  <label className="flex min-h-10 items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--color-accent)]" checked={pick.has(o.name)}
                      onChange={(e) => setPick((s) => { const n = new Set(s); if (e.target.checked) n.add(o.name); else n.delete(o.name); return n; })} />
                    <span><span className="font-bold">{o.name}</span> <span className="text-muted">· {o.kind === "npcs" ? "NPC" : "place"}{o.note ? ` · ${o.note}` : ""}</span></span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" disabled={busy || !pick.size}
              onClick={async () => { setBusy(true); const r = await makePages(made.offer.filter((o) => pick.has(o.name))); setBusy(false); setPagesNote("error" in r ? r.error : `Made ${r.made} page${r.made === 1 ? "" : "s"}.`); }}
              className="mt-2 h-10 rounded-xl border border-accent-line px-4 text-sm font-bold text-accent disabled:opacity-50">{busy ? "Making…" : `Make ${pick.size} page${pick.size === 1 ? "" : "s"}`}</button>
            {pagesNote && <p className="mt-2 text-sm text-soft">{pagesNote}</p>}
          </div>
        )}
        <button type="button" onClick={() => { setMade(null); setPagesNote(null); }} className="mt-5 block text-sm text-muted underline">Record another session</button>
      </section>
    );
  }

  return (
    <>
      <section className="mt-6 rounded-2xl border border-line bg-surface p-5">
        {canRecord ? (
          <div className="flex items-center gap-4">
            <button type="button" onClick={rec ? stop : start} aria-pressed={rec}
              className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 text-sm font-bold ${rec ? "border-danger bg-danger text-white" : "border-accent-line bg-accent-surface text-accent"}`}>
              {rec ? "Stop" : "Record"}
            </button>
            <div className="min-w-0">
              <p className="font-heading text-3xl font-bold tabular-nums">{clock(secs)}</p>
              <p className="text-sm text-muted">
                {rec ? <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 animate-pulse rounded-full bg-danger" />Recording · text arrives every {CHUNK_SECONDS / 60} minutes</span>
                  : secs ? "Paused. Press Record to go on." : "Keep this screen open while you play."}
              </p>
              {waiting > 0 && <p className="text-sm text-accent">Turning {waiting} piece{waiting === 1 ? "" : "s"} into text…</p>}
            </div>
          </div>
        ) : (
          <p className="text-sm text-soft">Recording needs speech-to-text, which isn&apos;t set up on this server (a Groq or OpenAI key in the AI settings does it). You can still type or paste what happened below.</p>
        )}
        <p className="mt-4 text-xs text-muted">Tell the table before you record. The audio isn&apos;t kept: each piece becomes text and is thrown away.</p>
      </section>

      <section className="mt-4">
        <label className="text-xs uppercase tracking-[0.12em] text-muted" htmlFor="notes-text">What was said{text ? ` · ${text.split(/\s+/).length} words` : ""}</label>
        <textarea id="notes-text" value={text} onChange={(e) => setText(e.target.value)} rows={10}
          placeholder="The recording shows up here, and you can fix it. Or type / paste what happened: who you met, what you found, what's still open."
          className="mt-1 w-full rounded-xl border border-line bg-bg p-3 text-[15px] leading-relaxed" />
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
        <label className="text-xs uppercase tracking-[0.12em] text-muted" htmlFor="notes-title">Page title</label>
        <input id="notes-title" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line bg-bg px-3" />
        <label className="mt-3 flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
          Keep everything that was said at the end of the page (DM only)
        </label>
        <button type="button" disabled={busy || rec || waiting > 0 || text.trim().length < 20} onClick={finish}
          className="mt-3 h-12 w-full rounded-xl bg-accent text-[15px] font-bold text-accent-text disabled:opacity-50">
          {busy ? (aiReady ? "The AI is writing the notes…" : "Saving…") : rec ? "Stop recording first" : waiting ? "Waiting for the last piece…" : aiReady ? "Make the notes" : "Save as notes"}
        </button>
        {text && !rec && (sure
          ? <p className="mt-2 text-sm text-soft">Throw away everything so far? <button type="button" onClick={() => { setText(""); setSecs(0); setSure(false); }} className="min-h-9 font-bold text-danger underline">Yes</button> · <button type="button" onClick={() => setSure(false)} className="min-h-9 underline">No</button></p>
          : <button type="button" onClick={() => setSure(true)} className="mt-2 min-h-9 text-sm text-muted underline">Start over</button>)}
      </section>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </>
  );
}
