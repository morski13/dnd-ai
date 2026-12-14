"use client";
// Private messages: pick a person, read your conversation, write. Only the two of you can ever read it.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Inbox, Message, Person } from "@/lib/messages-data";
import { createClient } from "@/lib/supabase/client";
import { markRead, sendMessage, unsend } from "./actions";

const ROLE: Record<Person["role"], string> = { dm: "DM", co_dm: "Co-DM", player: "Player" };
const time = (iso: string) => {
  const d = new Date(iso), now = new Date();
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

export function InboxView({ inbox, initialTo }: { inbox: Inbox; initialTo: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(initialTo && inbox.people.some((p) => p.id === initialTo) ? initialTo : null);
  const [sent, setSent] = useState<Message[]>([]); // shown at once, before the page refreshes
  const me = inbox.me!;

  // new messages arrive live (and a gentle refresh catches anything Realtime missed)
  useEffect(() => {
    if (!inbox.campaign) return;
    const supabase = createClient();
    const channel = supabase.channel(`messages-${me}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `to_user=eq.${me}` }, () => router.refresh())
      .subscribe();
    const poll = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 20000);
    return () => { supabase.removeChannel(channel); clearInterval(poll); };
  }, [inbox.campaign, me, router]);

  const all = [...inbox.messages, ...sent.filter((s) => !inbox.messages.some((m) => m.id === s.id))];
  const person = inbox.people.find((p) => p.id === open) ?? null;

  return (
    <div className="mt-5 md:grid md:grid-cols-[17rem_minmax(0,1fr)] md:gap-4">
      <ul className={`flex flex-col gap-2 ${person ? "hidden md:flex" : ""}`} aria-label="People">
        {inbox.people.length === 0 && <li className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">Nobody else is in this campaign yet. Share the invite code.</li>}
        {inbox.people.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => setOpen(p.id)} aria-current={open === p.id ? "true" : undefined}
              className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${open === p.id ? "border-accent bg-accent-surface" : "border-line bg-surface"}`}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-bg font-heading text-lg font-bold text-accent">{p.name.charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2"><span className="truncate font-semibold">{p.name}</span><span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{ROLE[p.role]}</span></span>
                <span className="block truncate text-xs text-muted">{p.last ? `${p.last.mine ? "You: " : ""}${p.last.body}` : p.characters.length ? `Plays ${p.characters.join(", ")}` : "No messages yet"}</span>
              </span>
              {p.unread > 0 && <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-accent-text">{p.unread}</span>}
            </button>
          </li>
        ))}
      </ul>
      {person ? (
        <Thread key={person.id} person={person} me={me} messages={all.filter((m) => m.from === person.id || m.to === person.id)}
          onBack={() => setOpen(null)} onSent={(m) => setSent((s) => [...s, m])} onUnsent={(id) => setSent((s) => s.filter((x) => x.id !== id))} />
      ) : (
        <p className="hidden rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted md:block">Pick someone to write to. Only the two of you can read it, not even the DM.</p>
      )}
    </div>
  );
}

function Thread({ person, me, messages, onBack, onSent, onUnsent }: {
  person: Person; me: string; messages: Message[]; onBack: () => void; onSent: (m: Message) => void; onUnsent: (id: string) => void;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const unread = messages.some((m) => m.from === person.id && !m.read);
  useEffect(() => { if (unread) markRead(person.id).then(() => router.refresh()); }, [unread, person.id, router]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);
  const send = () => {
    const body = text.trim();
    if (!body) return;
    start(async () => {
      const r = await sendMessage(person.id, body);
      if ("error" in r) { setError(r.error); return; }
      setError(null); setText("");
      onSent({ id: r.id, from: me, to: person.id, body, at: r.at, read: false });
    });
  };
  return (
    <section className="flex min-h-[60dvh] flex-col rounded-2xl border border-line bg-surface" aria-label={`Messages with ${person.name}`}>
      <header className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button type="button" onClick={onBack} className="inline-flex h-10 items-center px-1 text-sm text-accent md:hidden" aria-label="Back to people">‹ Back</button>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{person.name}</span>
          <span className="block truncate text-xs text-muted">{ROLE[person.role]}{person.characters.length ? ` · ${person.characters.join(", ")}` : ""} · private</span>
        </span>
      </header>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3" aria-live="polite">
        {messages.length === 0 && <p className="m-auto max-w-xs text-center text-sm text-muted">Nothing yet. Whisper a secret, a plan, or a note only {person.name} should see.</p>}
        {messages.map((m) => {
          const mine = m.from === me;
          return (
            <div key={m.id} className={`group max-w-[85%] rounded-2xl px-3 py-2 ${mine ? "self-end rounded-br-md bg-accent text-accent-text" : "self-start rounded-bl-md bg-bg"}`}>
              <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.body}</p>
              <p className={`mt-0.5 text-[10px] ${mine ? "text-accent-text/70" : "text-muted"}`}>
                {time(m.at)}{mine && m.read ? " · read" : ""}
                {mine && <button type="button" onClick={() => start(async () => { const r = await unsend(m.id); if ("error" in r) setError(r.error); else { onUnsent(m.id); router.refresh(); } })}
                  className="ml-2 underline opacity-70">unsend</button>}
              </p>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form className="flex items-end gap-2 border-t border-line p-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000} placeholder={`Message ${person.name}…`} aria-label="Message"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          className="max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-line bg-bg px-3 py-2.5 text-[15px] outline-none focus:border-accent" />
        <button disabled={pending || !text.trim()} className="h-11 shrink-0 rounded-xl bg-accent px-4 text-sm font-bold text-accent-text disabled:opacity-40">{pending ? "…" : "Send"}</button>
      </form>
      {error && <p className="px-3 pb-2 text-sm text-danger" role="alert">{error}</p>}
    </section>
  );
}
