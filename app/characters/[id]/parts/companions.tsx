"use client";
// Companions on the sheet: a pet, familiar, beast companion, steed, sidekick or summon. Their own HP and AC,
// and attacks that roll (to hit, then damage) and count in the stats like the character's rolls.
import { useEffect, useState, useTransition } from "react";
import { attackLine, COMPANION_KINDS, type Companion, type CompanionAttack, type CompanionKind } from "@/lib/companions";
import { addCompanion, findCreatures, removeCompanion, rollCompanion, updateCompanion, type CompanionRoll } from "../companion-actions";

type Found = Awaited<ReturnType<typeof findCreatures>>[number];

export function Companions({ characterId, initial, canEdit }: { characterId: string; initial: Companion[]; canEdit: boolean }) {
  const [list, setList] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const done = (r: { error: string } | { companions: Companion[] }) => { if ("error" in r) setError(r.error); else { setList(r.companions); setError(null); } };
  const change = (c: Companion) => { setList((l) => l.map((x) => (x.id === c.id ? c : x))); start(async () => done(await updateCompanion(characterId, c))); };

  if (!canEdit && list.length === 0) return null;
  return (
    <section aria-label="Companions">
      <div className="flex items-baseline justify-between">
        <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Companions</h3>
        {canEdit && !adding && <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-10 items-center text-sm text-accent underline">+ Add</button>}
      </div>
      {list.length === 0 && !adding && (
        <p className="mt-1 text-sm text-muted">A pet, familiar, beast companion, steed or sidekick: its own HP, AC and attacks that roll.</p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {list.map((c) => <Card key={c.id} c={c} characterId={characterId} canEdit={canEdit} busy={pending} onChange={change}
          onRemove={() => start(async () => done(await removeCompanion(characterId, c.id)))} />)}
      </ul>
      {adding && <AddForm busy={pending} onCancel={() => setAdding(false)}
        onAdd={(from, kind, name) => start(async () => { const r = await addCompanion(characterId, from, kind, name); done(r); if (!("error" in r)) setAdding(false); })} />}
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
    </section>
  );
}

function Card({ c, characterId, canEdit, busy, onChange, onRemove }: {
  c: Companion; characterId: string; canEdit: boolean; busy: boolean; onChange: (c: Companion) => void; onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [last, setLast] = useState<CompanionRoll | null>(null);
  const [crit, setCrit] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rolling, start] = useTransition();
  const pct = c.hpMax ? c.hp / c.hpMax : 0;
  const doRoll = (a: CompanionAttack, part: "hit" | "damage") => start(async () => {
    const r = await rollCompanion(characterId, c.id, a.name, part, "normal", part === "damage" && crit);
    if ("error" in r) { setErr(r.error); return; }
    setErr(null); setLast(r);
    if (part === "hit") setCrit(r.isCrit); else setCrit(false);
  });
  return (
    <li className="rounded-2xl border border-line bg-surface p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7fc25b]">{c.kind}{c.from && c.from !== c.name ? ` · ${c.from}` : ""}</p>
          <p className="truncate font-semibold">{c.name}</p>
        </div>
        <span className="shrink-0 rounded-md border border-line px-1.5 text-xs text-soft">AC {c.ac}</span>
        {canEdit && <button type="button" onClick={() => setEditing(!editing)} className="inline-flex min-h-9 shrink-0 items-center px-1 text-xs text-accent underline">{editing ? "Done" : "Edit"}</button>}
      </div>

      <div className="mt-2 flex items-center gap-2">
        {canEdit && <button type="button" aria-label={`${c.name}: 1 damage`} disabled={busy || c.hp <= 0} onClick={() => onChange({ ...c, hp: c.hp - 1 })} className="h-10 w-10 shrink-0 rounded-lg border border-line text-lg text-soft disabled:opacity-30">−</button>}
        <div className="min-w-0 flex-1">
          <div className="h-2.5 overflow-hidden rounded-full bg-bg"><div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: pct > 0.5 ? "#7fc25b" : pct > 0.25 ? "#e0b04a" : "#e8665a" }} /></div>
          <p className="mt-0.5 text-center text-xs text-soft">{c.hp} / {c.hpMax} HP{c.speed ? ` · ${c.speed}` : ""}{c.hp === 0 ? " · down" : ""}</p>
        </div>
        {canEdit && <button type="button" aria-label={`${c.name}: heal 1`} disabled={busy || c.hp >= c.hpMax} onClick={() => onChange({ ...c, hp: c.hp + 1 })} className="h-10 w-10 shrink-0 rounded-lg border border-line text-lg text-soft disabled:opacity-30">+</button>}
      </div>

      {c.attacks.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1.5 border-t border-line pt-2">
          {c.attacks.map((a) => (
            <li key={a.name} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-sm text-soft">{attackLine(a)}</span>
              {canEdit && a.kind === "attack" && <button type="button" disabled={rolling} onClick={() => doRoll(a, "hit")} className="h-9 shrink-0 rounded-lg bg-accent px-3 text-xs font-bold text-accent-text">Hit</button>}
              {canEdit && a.damage && <button type="button" disabled={rolling} onClick={() => doRoll(a, "damage")} className="h-9 shrink-0 rounded-lg border border-line px-3 text-xs font-bold text-soft">{crit ? "Crit dmg" : "Damage"}</button>}
            </li>
          ))}
        </ul>
      )}
      {last && (
        <p className="mt-2 rounded-lg bg-bg px-3 py-2 text-sm" aria-live="polite">
          <span className="text-muted">{last.label} · {last.part === "hit" ? "to hit" : "damage"}: </span>
          <b className={`font-heading text-xl ${last.isCrit && last.part === "hit" ? "text-accent" : ""}`}>{last.total}</b>
          <span className="text-xs text-muted"> ({last.expression}{last.dice.length ? ` · ${last.dice.join(", ")}` : ""}){last.part === "hit" && last.isCrit ? " · critical!" : last.part === "hit" && last.isFumble ? " · natural 1" : ""}</span>
        </p>
      )}
      {c.notes && !editing && <p className="mt-2 text-xs leading-snug text-muted">{c.notes}</p>}
      {editing && <Edit c={c} onSave={(x) => { onChange(x); setEditing(false); }} onRemove={onRemove} />}
      {err && <p className="mt-2 text-sm text-danger" role="alert">{err}</p>}
    </li>
  );
}

function Edit({ c, onSave, onRemove }: { c: Companion; onSave: (c: Companion) => void; onRemove: () => void }) {
  const [d, setD] = useState(c);
  const [sure, setSure] = useState(false);
  const f = "h-11 w-full rounded-xl border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent";
  const setAtk = (i: number, p: Partial<CompanionAttack>) => setD({ ...d, attacks: d.attacks.map((a, k) => (k === i ? { ...a, ...p } : a)) });
  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
      <label className="text-xs text-muted">Name<input value={d.name} maxLength={40} onChange={(e) => setD({ ...d, name: e.target.value })} className={`${f} mt-1`} /></label>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs text-muted">AC<input type="number" value={d.ac} onChange={(e) => setD({ ...d, ac: Number(e.target.value) })} className={`${f} mt-1`} /></label>
        <label className="text-xs text-muted">Max HP<input type="number" value={d.hpMax} onChange={(e) => setD({ ...d, hpMax: Number(e.target.value), hp: Math.min(d.hp, Number(e.target.value)) })} className={`${f} mt-1`} /></label>
        <label className="text-xs text-muted">Kind
          <select value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as CompanionKind })} className={`${f} mt-1 px-2 text-sm`}>
            {COMPANION_KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-1 text-xs text-muted">Attacks</p>
      {d.attacks.map((a, i) => (
        <div key={i} className="grid grid-cols-[1fr_4rem_5.5rem_2.5rem] gap-1.5">
          <input aria-label="Attack name" value={a.name} onChange={(e) => setAtk(i, { name: e.target.value })} className={f} />
          <input aria-label="To hit" type="number" value={a.bonus ?? 0} disabled={a.kind === "save"} onChange={(e) => setAtk(i, { bonus: Number(e.target.value) })} className={`${f} px-2`} />
          <input aria-label="Damage" value={a.damage} placeholder="1d6+2" onChange={(e) => setAtk(i, { damage: e.target.value })} className={`${f} px-2`} />
          <button type="button" aria-label={`Remove ${a.name}`} onClick={() => setD({ ...d, attacks: d.attacks.filter((_, k) => k !== i) })} className="h-11 rounded-xl border border-line text-muted">×</button>
        </div>
      ))}
      {d.attacks.length < 8 && <button type="button" onClick={() => setD({ ...d, attacks: [...d.attacks, { name: "Attack", kind: "attack", bonus: 4, damage: "1d6+2" }] })} className="self-start text-sm text-accent underline">+ Attack</button>}
      <label className="text-xs text-muted">Notes<textarea value={d.notes ?? ""} maxLength={500} rows={2} onChange={(e) => setD({ ...d, notes: e.target.value })} className="mt-1 w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent" /></label>
      <div className="mt-1 flex items-center gap-2">
        <button type="button" onClick={() => onSave(d)} className="h-11 flex-1 rounded-xl bg-accent text-sm font-bold text-accent-text">Save</button>
        <button type="button" onClick={() => (sure ? onRemove() : setSure(true))} className={`h-11 rounded-xl border px-3 text-sm ${sure ? "border-danger-line text-danger" : "border-line text-muted"}`}>{sure ? "Sure? Remove" : "Remove"}</button>
      </div>
    </div>
  );
}

function AddForm({ busy, onAdd, onCancel }: { busy: boolean; onAdd: (from: string | null, kind: CompanionKind, name: string) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<CompanionKind>("Pet");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const [name, setName] = useState("");
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => { findCreatures(q).then((r) => { if (alive) setFound(r); }); }, q ? 250 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const f = "h-11 w-full rounded-xl border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent";
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-2xl border border-accent-line bg-accent-surface p-3">
      <p className="font-semibold">Add a companion</p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="What is it?">
        {COMPANION_KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
            className={`h-9 rounded-full border px-3 text-xs ${kind === k ? "border-accent bg-accent font-bold text-accent-text" : "border-line text-soft"}`}>{k}</button>
        ))}
      </div>
      <input value={q} onChange={(e) => { setQ(e.target.value); setPick(null); }} placeholder="Search creatures: wolf, owl, riding horse…" aria-label="Search creatures" className={f} />
      <ul className="flex max-h-52 flex-col gap-1 overflow-y-auto">
        {found.map((m) => (
          <li key={m.name}>
            <button type="button" aria-pressed={pick === m.name} onClick={() => setPick(pick === m.name ? null : m.name)}
              className={`flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 text-left text-sm ${pick === m.name ? "border-accent bg-bg" : "border-transparent"}`}>
              <span className="min-w-0 flex-1 truncate font-semibold">{m.name}</span>
              <span className="shrink-0 text-xs text-muted">CR {m.cr ?? "?"} · AC {m.ac ?? "?"} · {m.hp ?? "?"} HP</span>
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="px-1 text-sm text-muted">Nothing found. Make your own below.</li>}
      </ul>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={pick ? `Its name (optional): ${pick}` : "Its name"} aria-label="Its name" className={f} />
      <div className="flex gap-2">
        <button type="button" disabled={busy || (!pick && !name.trim())} onClick={() => onAdd(pick, kind, name.trim())}
          className="h-11 flex-1 rounded-xl bg-accent text-sm font-bold text-accent-text disabled:opacity-40">{busy ? "Adding…" : pick ? `Add ${name.trim() || pick}` : "Make my own"}</button>
        <button type="button" onClick={onCancel} className="h-11 rounded-xl border border-line px-4 text-sm text-soft">Cancel</button>
      </div>
    </div>
  );
}
