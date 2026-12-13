"use client";
// The DM screen: one page to run the game from. Trackers (Strah sela, a doom clock), the part you're playing
// with its read-aloud text and checks, and every character's HP and uses (Dah, Rage, spell slots) at a glance.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ScreenCharacter, ScreenData, ScreenPlan } from "@/lib/screen-data";
import type { PlanPart, Tracker } from "@/lib/screen/plan";
import { setStatus } from "../actions";
import { nudgeHp, saveTrackers, setUses } from "./actions";

export function ScreenView({ data }: { data: ScreenData }) {
  const firstOpen = Math.max(0, data.plans.findIndex((p) => !p.done && p.plan.parts.length > 0));
  const [plans, setPlans] = useState(data.plans);
  const [at, setAt] = useState(firstOpen);
  const plan = plans[at] ?? null;
  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div className="flex min-w-0 flex-col gap-5">
        <Trackers initial={data.trackers} />
        {plans.length > 0 ? (
          <>
            <Timeline plans={plans} at={at} onPick={setAt} />
            {plan && <PlanCard key={plan.id} plan={plan} last={at === plans.length - 1}
              onDone={(done) => {
                setPlans((ps) => ps.map((p, i) => (i === at ? { ...p, done } : p)));
                if (done && at < plans.length - 1) setAt(at + 1);
              }} />}
          </>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">
            No session plans yet. Write them in <Link href="/campaign" className="text-accent underline">Campaign → Session plans</Link>, one page per part
            (“1 · Arrival”, “2 · First night”…). Lines that start with “Read aloud:” show here as text to read to the table.
          </p>
        )}
      </div>
      <Party initial={data.party} />
    </div>
  );
}

// ------------------------------------------------------------------ trackers
function Trackers({ initial }: { initial: Tracker[] }) {
  const [list, setList] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = (next: Tracker[]) => {
    setList(next);
    start(async () => { const r = await saveTrackers(next); if ("error" in r) setError(r.error); else setError(null); });
  };
  const set = (i: number, patch: Partial<Tracker>) => save(list.map((t, k) => (k === i ? { ...t, ...patch } : t)));
  return (
    <section aria-label="Trackers">
      <div className="flex items-baseline justify-between">
        <h2 className="font-heading text-xl font-bold">Trackers</h2>
        <button type="button" onClick={() => setEditing(!editing)} className="inline-flex min-h-10 items-center text-sm text-accent underline">{editing ? "Done" : list.length ? "Edit" : "Add one"}</button>
      </div>
      {list.length === 0 && !editing && <p className="mt-1 text-sm text-muted">Counters for the table: a village&apos;s fear, a doom clock, days left. Tap “Add one”.</p>}
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {list.map((t, i) => (
          <div key={t.id} className="rounded-2xl border border-line bg-surface p-4">
            {editing ? (
              <div className="flex flex-col gap-2">
                <input aria-label="Tracker name" defaultValue={t.name} maxLength={40} onBlur={(e) => e.target.value.trim() && e.target.value !== t.name && set(i, { name: e.target.value })}
                  className="h-11 rounded-xl border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent" />
                <div className="flex items-center gap-2">
                  <label className="text-sm text-muted">Up to
                    <input type="number" min={1} max={100} defaultValue={t.max} onBlur={(e) => set(i, { max: Number(e.target.value) || t.max, value: Math.min(t.value, Number(e.target.value) || t.max) })}
                      className="ml-2 h-11 w-20 rounded-xl border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent" />
                  </label>
                  <button type="button" onClick={() => save(list.filter((_, k) => k !== i))} className="ml-auto inline-flex min-h-10 items-center text-sm text-danger underline">Remove</button>
                </div>
                <textarea aria-label="What the levels mean" defaultValue={t.note ?? ""} maxLength={300} rows={2} placeholder="What the levels mean (optional): 0–2 friendly · 5+ watched · 9+ mob"
                  onBlur={(e) => e.target.value !== (t.note ?? "") && set(i, { note: e.target.value })}
                  className="rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent" />
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <button type="button" aria-label={`${t.name} down`} disabled={t.value <= 0} onClick={() => set(i, { value: t.value - 1 })}
                    className="h-12 w-12 shrink-0 rounded-xl border border-line text-2xl text-soft disabled:opacity-30">−</button>
                  <div className="min-w-0 flex-1 text-center">
                    <p className="truncate text-xs font-bold uppercase tracking-[0.12em] text-muted">{t.name}</p>
                    <p className="font-heading text-4xl font-bold leading-none text-accent" aria-live="polite">{t.value}<span className="text-lg text-muted"> / {t.max}</span></p>
                  </div>
                  <button type="button" aria-label={`${t.name} up`} disabled={t.value >= t.max} onClick={() => set(i, { value: t.value + 1 })}
                    className="h-12 w-12 shrink-0 rounded-xl bg-accent text-2xl font-bold text-accent-text disabled:opacity-30">+</button>
                </div>
                <Meter value={t.value} max={t.max} />
                {t.note && <p className="mt-2 text-xs leading-snug text-muted">{t.note}</p>}
              </>
            )}
          </div>
        ))}
        {editing && list.length < 12 && (
          <button type="button" onClick={() => save([...list, { id: `t${Date.now().toString(36)}`, name: "New tracker", value: 0, max: 10 }])}
            className="flex min-h-24 items-center justify-center rounded-2xl border border-dashed border-line text-sm font-bold text-accent">+ Add a tracker</button>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
    </section>
  );
}

function Meter({ value, max }: { value: number; max: number }) {
  if (max > 20) return <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg"><div className="h-full rounded-full bg-accent" style={{ width: `${(value / max) * 100}%` }} /></div>;
  return (
    <div className="mt-3 flex gap-1" aria-hidden>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i < value ? `color-mix(in oklab, var(--color-accent) ${55 + (45 * i) / max}%, #c0392b)` : "var(--color-bg)" }} />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ the story, part by part
function Timeline({ plans, at, onPick }: { plans: ScreenPlan[]; at: number; onPick: (i: number) => void }) {
  const strip = useRef<HTMLElement>(null);
  // keep the part you're on in sight (on a phone the strip scrolls sideways)
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>('[aria-current="step"]');
    if (strip.current && el) strip.current.scrollTo({ left: el.offsetLeft - strip.current.offsetLeft - 20, behavior: "smooth" });
  }, [at]);
  return (
    <nav ref={strip} aria-label="Parts of the story" className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <ol className="flex min-w-max gap-2 pb-1">
        {plans.map((p, i) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(i)} aria-current={i === at ? "step" : undefined}
              className={`flex h-11 max-w-[15rem] items-center gap-2 rounded-full border px-3 text-sm ${i === at ? "border-accent bg-accent-surface font-bold text-accent" : p.done ? "border-line text-muted" : "border-line text-soft"}`}>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${p.done ? "bg-[#4f7a3a] text-white" : i === at ? "bg-accent text-accent-text" : "border border-line"}`}>{p.done ? "✓" : i + 1}</span>
              <span className="truncate">{p.title.replace(/^\s*\d+\s*[·.:-]\s*/, "")}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function PlanCard({ plan, last, onDone }: { plan: ScreenPlan; last: boolean; onDone: (done: boolean) => void }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<Set<number>>(new Set([0]));
  const toggle = (i: number) => { const s = new Set(open); if (s.has(i)) s.delete(i); else s.add(i); setOpen(s); };
  const mark = (done: boolean) => start(async () => { onDone(done); await setStatus(plan.id, done ? "done" : null); });
  return (
    <section className="rounded-[18px] border border-line bg-surface p-4 md:p-5" aria-label={plan.title}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-accent">{plan.done ? "Done" : "Now playing"}</p>
          <h2 className="mt-0.5 font-heading text-2xl font-bold leading-tight">{plan.title}</h2>
        </div>
        <Link href={`/campaign/e/${plan.id}`} className="inline-flex min-h-10 shrink-0 items-center text-sm text-accent underline">Full page</Link>
      </div>
      {plan.plan.intro.length > 0 && <p className="mt-2 text-[15px] leading-relaxed text-soft">{plan.plan.intro.join(" ")}</p>}

      <div className="mt-4 flex flex-col gap-2">
        {plan.plan.parts.map((part, i) => <Part key={i} part={part} open={open.has(i)} onToggle={() => toggle(i)} />)}
      </div>

      <button type="button" disabled={pending} onClick={() => mark(!plan.done)}
        className={`mt-4 h-12 w-full rounded-xl text-[15px] font-bold ${plan.done ? "border border-line text-soft" : "bg-accent text-accent-text"}`}>
        {plan.done ? "Not done yet" : last ? "Mark done" : "Done · next part"}
      </button>
    </section>
  );
}

function Part({ part, open, onToggle }: { part: PlanPart; open: boolean; onToggle: () => void }) {
  const count = part.readAloud.length + part.checks.length;
  return (
    <div className="rounded-xl border border-line bg-bg">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 w-full items-center gap-2 px-3 text-left">
        <span className="min-w-0 flex-1 font-semibold">{part.heading}</span>
        {!open && count > 0 && <span className="text-xs text-muted">{part.readAloud.length ? `${part.readAloud.length} to read` : ""}{part.readAloud.length && part.checks.length ? " · " : ""}{part.checks.length ? `${part.checks.length} check${part.checks.length === 1 ? "" : "s"}` : ""}</span>}
        <span className={`text-muted transition-transform ${open ? "rotate-90" : ""}`} aria-hidden>›</span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          {part.readAloud.map((r, i) => (
            <blockquote key={i} className="rounded-lg border-l-4 border-accent bg-[#2a2216] px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent">Read aloud</p>
              <p className="mt-1 font-heading text-[17px] leading-relaxed text-text">{r}</p>
            </blockquote>
          ))}
          {part.checks.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {part.checks.map((c, i) => (
                <li key={i} className="flex gap-2 text-[14px] leading-snug text-soft">
                  <span className="mt-0.5 shrink-0 self-start rounded-md bg-[#1d2a30] px-1.5 py-0.5 text-[10px] font-bold text-[#7fc0dd]">{c.match(/DC\s*\d+/)?.[0] ?? "DC"}</span>
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          )}
          {part.notes.length > 0 && (
            <ul className="flex flex-col gap-1 text-[14px] leading-snug text-soft">
              {part.notes.map((n, i) => (n === n.toUpperCase() && /\p{L}/u.test(n)
                ? <li key={i} className="pt-1 text-[11px] font-bold tracking-[0.12em] text-muted">{n}</li>
                : <li key={i} className="flex gap-2"><span className="text-muted" aria-hidden>•</span><span>{n}</span></li>))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ the party
function Party({ initial }: { initial: ScreenCharacter[] }) {
  const [party, setParty] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const patch = (id: string, f: (c: ScreenCharacter) => ScreenCharacter) => setParty((ps) => ps.map((c) => (c.id === id ? f(c) : c)));
  const hp = (c: ScreenCharacter, d: number) => {
    patch(c.id, (x) => ({ ...x, hp: Math.max(0, Math.min(x.hpMax, x.hp + d)) }));
    start(async () => { const r = await nudgeHp(c.id, d); if ("error" in r) setError(r.error); });
  };
  const uses = (c: ScreenCharacter, name: string, used: number) => {
    patch(c.id, (x) => ({ ...x, resources: x.resources.map((r) => (r.name === name ? { ...r, used } : r)) }));
    start(async () => { const r = await setUses(c.id, name, used); if ("error" in r) setError(r.error); });
  };
  return (
    <section aria-label="The party" className="lg:sticky lg:top-6">
      <h2 className="font-heading text-xl font-bold">The party</h2>
      {party.length === 0 ? <p className="mt-1 text-sm text-muted">No characters yet.</p> : (
        <ul className="mt-2 flex flex-col gap-2">
          {party.map((c) => {
            const pct = c.hpMax ? c.hp / c.hpMax : 0;
            return (
              <li key={c.id} className="rounded-2xl border border-line bg-surface p-3">
                <div className="flex items-baseline gap-2">
                  <p className="min-w-0 flex-1 truncate font-semibold">{c.name}</p>
                  {c.ac != null && <span className="shrink-0 rounded-md border border-line px-1.5 text-xs text-soft">AC {c.ac}</span>}
                </div>
                <p className="truncate text-xs text-muted">{[c.cls, c.who].filter(Boolean).join(" · ") || "Not claimed yet"}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button type="button" aria-label={`${c.name}: 1 damage`} onClick={() => hp(c, -1)} className="h-10 w-10 shrink-0 rounded-lg border border-line text-lg text-soft">−</button>
                  <div className="min-w-0 flex-1">
                    <div className="h-2.5 overflow-hidden rounded-full bg-bg">
                      <div className="h-full rounded-full transition-[width]" style={{ width: `${pct * 100}%`, background: pct > 0.5 ? "#7fc25b" : pct > 0.25 ? "#e0b04a" : "#e8665a" }} />
                    </div>
                    <p className="mt-0.5 text-center text-xs text-soft" aria-live="polite">{c.hp} / {c.hpMax} HP{c.temp ? ` · +${c.temp} temp` : ""}{c.hp === 0 ? " · down" : ""}</p>
                  </div>
                  <button type="button" aria-label={`${c.name}: heal 1`} onClick={() => hp(c, 1)} className="h-10 w-10 shrink-0 rounded-lg border border-line text-lg text-soft">+</button>
                </div>
                {c.resources.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-1.5 border-t border-line pt-2">
                    {c.resources.map((r) => {
                      const left = r.max - r.used;
                      const star = /^dah$/i.test(r.name);
                      return (
                        <li key={r.name} className="flex items-center gap-2">
                          <span className={`min-w-0 flex-1 truncate text-xs ${star ? "font-bold text-accent" : "text-soft"}`}>{r.name}</span>
                          {r.max <= 8 ? (
                            <span className="flex shrink-0 gap-1">
                              {Array.from({ length: r.max }, (_, i) => (
                                <button key={i} type="button" aria-label={`${r.name}: ${i < left ? "use one" : "get one back"}`}
                                  onClick={() => uses(c, r.name, i < left ? r.used + 1 : r.used - 1)}
                                  className={`h-6 w-6 rounded-full border ${i < left ? (star ? "border-accent bg-accent" : "border-[#7fc0dd] bg-[#7fc0dd]") : "border-line"}`} />
                              ))}
                            </span>
                          ) : (
                            <span className="flex shrink-0 items-center gap-1">
                              <button type="button" aria-label={`${r.name}: use one`} onClick={() => uses(c, r.name, r.used + 1)} disabled={left <= 0} className="h-8 w-8 rounded-lg border border-line text-soft disabled:opacity-30">−</button>
                              <span className="w-10 text-center text-xs text-soft">{left}/{r.max}</span>
                              <button type="button" aria-label={`${r.name}: get one back`} onClick={() => uses(c, r.name, r.used - 1)} disabled={r.used <= 0} className="h-8 w-8 rounded-lg border border-line text-soft disabled:opacity-30">+</button>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted">Out of a fight. In a fight, <Link href="/session" className="text-accent underline">Session mode</Link> tracks HP, turns and rolls.</p>
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
    </section>
  );
}
