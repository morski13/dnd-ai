"use client";
// The fight sheet. Everything the DM touches during the fight is kept on this device (HP, uses, conditions,
// counters), so a reload or a dead phone doesn't lose the fight. The counters' names and the notes are saved with the fight.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { roll, type Advantage } from "@/lib/dice";
import { applyHp, saves, SECTION_LABEL, sheetLines, type SheetCreature, type SheetLine, type Tracker } from "@/lib/fight-sheet";
import { useDice } from "../../../components/dice/dice-provider";
import { saveSheetSetup } from "../../actions";

type Party = { id: string; name: string; ac: number; hp: number; passive: number; spellDc: number | null }[];
type State = {
  round: number;
  hp: Record<string, { hp: number; temp: number }>;
  init: Record<string, number>;
  used: Record<string, number>;      // `${creature}|${line}` → uses spent
  spent: Record<string, boolean>;    // recharge ability used, waiting to come back
  cond: Record<string, string[]>;
  count: Record<string, number>;     // fight counters
};
type Last = { who: string; label: string; text: string; crit?: boolean; fumble?: boolean };

const CONDITIONS = ["Prone", "Restrained", "Grappled", "Frightened", "Poisoned", "Blinded", "Stunned", "Incapacitated", "Charmed", "Koncentracija"];
const blank = (): State => ({ round: 1, hp: {}, init: {}, used: {}, spent: {}, cond: {}, count: {} });
const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function FightSheet({ fight, creatures, trackers: savedTrackers, notes: savedNotes, party }: {
  fight: { id: string; name: string }; creatures: SheetCreature[]; trackers: Tracker[]; notes: string; party: Party;
}) {
  const store = `fight-sheet:${fight.id}`;
  const [s, setS] = useState<State>(blank);
  const [loaded, setLoaded] = useState(false);
  const [last, setLast] = useState<Last | null>(null);
  const [trackers, setTrackers] = useState(savedTrackers);
  const [notes, setNotes] = useState(savedNotes);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const dice = useDice();

  useEffect(() => {
    try { const raw = localStorage.getItem(store); if (raw) setS({ ...blank(), ...JSON.parse(raw) }); } catch { /* private mode */ } // eslint-disable-line react-hooks/set-state-in-effect -- read once from this device
    setLoaded(true);
  }, [store]);
  useEffect(() => { if (loaded) try { localStorage.setItem(store, JSON.stringify(s)); } catch { /* full */ } }, [s, loaded, store]);

  const up = (f: (x: State) => State) => setS((x) => f(structuredClone(x)));
  const hpOf = (c: SheetCreature) => s.hp[c.key] ?? { hp: c.stats.hp, temp: 0 };

  async function doRoll(who: string, label: string, expression: string, opts: { adv?: Advantage; crit?: boolean; tone?: "damage" | "heal" | "plain" } = {}) {
    let r;
    try { r = roll(expression, { advantage: opts.adv ?? "normal", critical: opts.crit }); } catch { setLast({ who, label, text: `Ne mogu da bacim „${expression}“` }); return null; }
    const d20 = /^1d20/.test(expression);
    setLast({ who, label, text: `${r.total}  ·  ${r.expression} [${r.diceAll.join(", ")}]`, crit: d20 && r.isCrit, fumble: d20 && r.isFumble });
    void dice.show({ expression: r.expression, diceAll: r.diceAll, dice: r.dice, total: r.total, isCrit: d20 && r.isCrit, isFumble: d20 && r.isFumble, label: `${who}: ${label}`, tone: opts.tone ?? "plain" });
    return r;
  }

  async function rollInitAll() {
    const init: Record<string, number> = {};
    for (const c of creatures) init[c.key] = roll(`1d20${sign(c.stats.init ?? 0)}`).total;
    up((x) => ({ ...x, init }));
    setLast({ who: "Svi", label: "Inicijativa", text: creatures.map((c) => `${c.name} ${init[c.key]}`).join(" · ") });
  }

  async function saveSetup() {
    setSaving("Čuvam…");
    const r = await saveSheetSetup(fight.id, trackers, notes);
    setSaving("error" in r ? r.error : "Sačuvano");
    if (!("error" in r)) setEditing(false);
  }

  const order = useMemo(() => [...creatures].sort((a, b) => (s.init[b.key] ?? -99) - (s.init[a.key] ?? -99)), [creatures, s.init]);
  const hasInit = Object.keys(s.init).length > 0;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Link href={`/fights/${fight.id}`} className="text-sm text-muted">← Plan borbe</Link>
        <Link href="/fights" className="text-sm text-muted">Sve borbe</Link>
      </div>
      <p className="mt-3 text-xs uppercase tracking-[0.12em] text-muted">Borbeni list</p>
      <h1 className="font-heading text-3xl font-bold leading-tight">{fight.name}</h1>

      {/* round + initiative */}
      <div className="sticky top-0 z-20 -mx-4 mt-3 flex items-center gap-2 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center rounded-xl border border-line">
          <button type="button" aria-label="Prethodna runda" onClick={() => up((x) => ({ ...x, round: Math.max(1, x.round - 1) }))} className="h-10 w-10 text-lg">−</button>
          <span className="min-w-20 text-center text-sm font-bold">Runda {s.round}</span>
          <button type="button" aria-label="Sledeća runda" onClick={() => up((x) => ({ ...x, round: x.round + 1 }))} className="h-10 w-10 text-lg">+</button>
        </div>
        <button type="button" onClick={rollInitAll} className="h-10 rounded-xl border border-line px-3 text-sm font-bold">Inicijativa</button>
        <div className="ml-auto">
          {sure
            ? <span className="text-sm">Nova borba? <button type="button" onClick={() => { setS(blank()); setSure(false); setLast(null); }} className="min-h-9 font-bold text-danger underline">Da</button> <button type="button" onClick={() => setSure(false)} className="min-h-9 underline">Ne</button></span>
            : <button type="button" onClick={() => setSure(true)} className="h-10 px-2 text-sm text-muted underline">Od početka</button>}
        </div>
      </div>

      {last && (
        <div role="status" className={`sticky top-14 z-10 mt-2 rounded-xl border px-3 py-2 text-sm ${last.crit ? "border-success-line bg-success-bg" : last.fumble ? "border-danger-line bg-danger-bg" : "border-accent-line bg-accent-surface"}`}>
          <span className="font-bold">{last.who} · {last.label}:</span> <span className="tabular-nums">{last.text}</span>
          {last.crit && <span className="ml-1 font-bold text-success">Prirodna 20!</span>}{last.fumble && <span className="ml-1 font-bold text-danger">Prirodna 1</span>}
        </div>
      )}

      {/* jump to a creature */}
      <nav aria-label="Stvorenja" className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {(hasInit ? order : creatures).map((c) => {
          const h = hpOf(c);
          return (
            <a key={c.key} href={`#c-${c.key.replace(/[^a-z0-9]/gi, "")}`} className={`shrink-0 rounded-xl border px-3 py-1.5 text-sm ${h.hp === 0 ? "border-line text-muted line-through" : c.side === "ally" ? "border-success-line" : "border-line"}`}>
              {hasInit && <span className="mr-1 font-bold text-accent">{s.init[c.key]}</span>}{c.name} <span className="tabular-nums text-muted">{h.hp}/{c.stats.hp}</span>
            </a>
          );
        })}
      </nav>

      {/* party at a glance */}
      {party.length > 0 && (
        <section className="mt-4 rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">Družina</p>
          <ul className="mt-1 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {party.map((p) => (
              <li key={p.id} className="flex items-baseline justify-between gap-2 border-b border-line/60 py-1 text-sm last:border-0">
                <span className="truncate font-semibold">{p.name.split(",")[0]}</span>
                <span className="shrink-0 tabular-nums text-muted">AC <b className="text-text">{p.ac}</b> · HP {p.hp} · PP {p.passive}{p.spellDc ? ` · DC ${p.spellDc}` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* the fight's own counters and notes */}
      <section className="mt-4 rounded-2xl border border-line bg-surface p-3">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">Brojači i beleške borbe</p>
          <button type="button" onClick={() => { setEditing((e) => !e); setSaving(null); }} className="min-h-9 text-sm text-accent underline">{editing ? "Zatvori" : "Uredi"}</button>
        </div>
        {trackers.length === 0 && !editing && <p className="mt-1 text-sm text-muted">Nema brojača. „Uredi“ dodaje npr. Ćupovi 8 ili Legendarni otpor 3.</p>}
        <ul className="mt-2 flex flex-col gap-2">
          {trackers.map((t, i) => {
            const n = s.count[t.name] ?? t.max;
            return (
              <li key={i} className="flex flex-wrap items-center gap-2">
                {editing ? (
                  <>
                    <input value={t.name} onChange={(e) => setTrackers((ts) => ts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label="Ime brojača" className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-bg px-2 text-sm" />
                    <input type="number" min={1} max={99} value={t.max} onChange={(e) => setTrackers((ts) => ts.map((x, j) => (j === i ? { ...x, max: Number(e.target.value) || 1 } : x)))} aria-label="Najviše" className="h-10 w-16 rounded-lg border border-line bg-bg px-2 text-sm" />
                    <button type="button" onClick={() => setTrackers((ts) => ts.filter((_, j) => j !== i))} className="h-10 px-2 text-sm text-danger">Obriši</button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 text-sm font-semibold">{t.name}</span>
                    <button type="button" aria-label={`${t.name} manje`} onClick={() => up((x) => ({ ...x, count: { ...x.count, [t.name]: Math.max(0, n - 1) } }))} className="h-10 w-10 rounded-lg border border-line text-lg">−</button>
                    <span className="w-14 text-center font-heading text-xl font-bold tabular-nums">{n}<span className="text-sm text-muted">/{t.max}</span></span>
                    <button type="button" aria-label={`${t.name} više`} onClick={() => up((x) => ({ ...x, count: { ...x.count, [t.name]: Math.min(t.max, n + 1) } }))} className="h-10 w-10 rounded-lg border border-line text-lg">+</button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {editing && (
          <>
            <button type="button" onClick={() => setTrackers((ts) => [...ts, { name: "Novi brojač", max: 3 }])} className="mt-2 h-10 rounded-lg border border-dashed border-line px-3 text-sm">+ Brojač</button>
            <label className="mt-3 block text-xs uppercase tracking-[0.12em] text-muted" htmlFor="fight-notes">Beleške (samo ti ih vidiš)</label>
            <textarea id="fight-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={8} className="mt-1 w-full rounded-xl border border-line bg-bg p-2 text-sm leading-relaxed" />
            <button type="button" onClick={saveSetup} className="mt-2 h-11 w-full rounded-xl bg-accent text-sm font-bold text-accent-text">Sačuvaj brojače i beleške</button>
          </>
        )}
        {saving && <p className="mt-1 text-sm text-soft">{saving}</p>}
        {!editing && notes && (
          <details className="mt-2">
            <summary className="min-h-9 cursor-pointer text-sm font-semibold">Beleške</summary>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-soft">{notes}</p>
          </details>
        )}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {(hasInit ? order : creatures).map((c) => (
          <CreatureCard key={c.key} c={c} s={s} up={up} hp={hpOf(c)} doRoll={doRoll} />
        ))}
      </div>
      {creatures.length === 0 && <p className="mt-6 text-sm text-muted">Ova borba nema nijedno stvorenje. Dodaj ih u <Link href={`/fights/${fight.id}`} className="text-accent underline">planu borbe</Link>.</p>}
    </>
  );
}

function CreatureCard({ c, s, up, hp, doRoll }: {
  c: SheetCreature; s: State; up: (f: (x: State) => State) => void; hp: { hp: number; temp: number };
  doRoll: (who: string, label: string, expr: string, o?: { adv?: Advantage; crit?: boolean; tone?: "damage" | "heal" | "plain" }) => Promise<unknown>;
}) {
  const st = c.stats;
  const [amount, setAmount] = useState("");
  const [adv, setAdv] = useState<Advantage>("normal");
  const lines = useMemo(() => sheetLines(st), [st]);
  const sections = [...new Set(lines.map((l) => l.section))];
  const down = hp.hp === 0;
  const pct = Math.max(0, Math.min(100, (hp.hp / Math.max(1, st.hp)) * 100));
  const conds = s.cond[c.key] ?? [];

  function changeHp(kind: "damage" | "heal" | "temp") {
    const n = Number(amount);
    if (!n) return;
    up((x) => ({ ...x, hp: { ...x.hp, [c.key]: applyHp(x.hp[c.key] ?? { hp: st.hp, temp: 0 }, st.hp, n, kind) } }));
    setAmount("");
  }

  return (
    <article id={`c-${c.key.replace(/[^a-z0-9]/gi, "")}`} className={`scroll-mt-28 rounded-2xl border bg-surface p-4 ${down ? "border-line opacity-60" : c.side === "ally" ? "border-success-line" : "border-line"}`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">{c.side === "ally" ? "Saveznik" : "Neprijatelj"}{st.cr ? ` · CR ${st.cr}` : ""}{s.init[c.key] != null ? ` · Init ${s.init[c.key]}` : ""}</p>
          <h2 className="font-heading text-2xl font-bold leading-tight">{c.name}</h2>
          {st.size_type && <p className="text-sm italic text-muted">{st.size_type}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-center rounded-xl border border-line px-3 py-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">AC</span>
          <span className="font-heading text-2xl font-bold">{st.ac}</span>
        </div>
      </header>

      {/* HP */}
      <div className="mt-3">
        <div className="flex items-baseline justify-between">
          <span className="font-heading text-3xl font-bold tabular-nums">{hp.hp}<span className="text-base text-muted">/{st.hp}</span>{hp.temp > 0 && <span className="ml-2 text-base text-accent">+{hp.temp} temp</span>}</span>
          {down ? <span className="text-sm font-bold text-danger">Pao</span> : hp.hp <= st.hp / 2 ? <span className="text-sm font-bold text-danger">Bloodied</span> : null}
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2"><div className={`h-full ${pct <= 50 ? "bg-danger" : "bg-success"}`} style={{ width: `${pct}%` }} /></div>
        <div className="mt-2 flex gap-2">
          <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => { if (e.key === "Enter") changeHp("damage"); }}
            placeholder="0" aria-label={`Koliko, ${c.name}`} className="h-11 w-16 rounded-xl border border-line bg-bg px-2 text-center text-lg tabular-nums" />
          <button type="button" onClick={() => changeHp("damage")} className="h-11 flex-1 rounded-xl bg-danger text-sm font-bold text-white">Šteta</button>
          <button type="button" onClick={() => changeHp("heal")} className="h-11 flex-1 rounded-xl border border-success-line bg-success-bg text-sm font-bold">Leči</button>
          <button type="button" onClick={() => changeHp("temp")} className="h-11 rounded-xl border border-line px-2 text-xs">Temp</button>
        </div>
      </div>

      <p className="mt-3 text-sm text-soft">
        {st.speed && <><b>Brzina</b> {st.speed} · </>}
        <button type="button" onClick={() => doRoll(c.name, "Inicijativa", `1d20${sign(st.init ?? 0)}`).then((r) => { const t = (r as { total?: number } | null)?.total; if (t != null) up((x) => ({ ...x, init: { ...x.init, [c.key]: t } })); })}
          className="min-h-9 font-semibold text-accent underline">Inicijativa {sign(st.init ?? 0)}</button>
      </p>

      {/* advantage for the next d20 rolls */}
      <div className="mt-2 grid grid-cols-3 rounded-xl bg-surface-2 p-1 text-xs">
        {([["normal", "Normalno"], ["advantage", "Prednost"], ["disadvantage", "Mana"]] as const).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setAdv(v)} className={`h-8 rounded-lg ${adv === v ? "bg-bg font-bold" : "text-muted"}`}>{l}</button>
        ))}
      </div>

      {/* abilities: tap = saving throw */}
      <div className="mt-2 grid grid-cols-6 gap-1">
        {saves(st).map((a) => (
          <button key={a.ability} type="button" onClick={() => doRoll(c.name, `${a.ability} spasavanje`, `1d20${sign(a.save)}`, { adv })}
            className="flex flex-col items-center rounded-lg border border-line py-1" aria-label={`${a.ability} spasavanje ${sign(a.save)}`}>
            <span className="text-[10px] font-bold text-muted">{a.ability}</span>
            <span className="text-sm font-bold">{sign(a.mod)}</span>
            <span className={`text-[10px] ${a.save !== a.mod ? "font-bold text-accent" : "text-muted"}`}>sp {sign(a.save)}</span>
          </button>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-muted">Dodirni sposobnost za spasavanje.</p>

      {(st.skills || st.senses || st.resistances || st.immunities || st.vulnerabilities || st.languages) && (
        <dl className="mt-2 space-y-0.5 text-sm text-soft">
          {st.skills && <div><dt className="inline font-bold">Veštine </dt><dd className="inline">{st.skills}</dd></div>}
          {st.vulnerabilities && <div><dt className="inline font-bold text-success">Ranjiv </dt><dd className="inline">{st.vulnerabilities}</dd></div>}
          {st.resistances && <div><dt className="inline font-bold">Otpornost </dt><dd className="inline">{st.resistances}</dd></div>}
          {st.immunities && <div><dt className="inline font-bold">Imunitet </dt><dd className="inline">{st.immunities}</dd></div>}
          {st.senses && <div><dt className="inline font-bold">Čula </dt><dd className="inline">{st.senses}</dd></div>}
          {st.languages && <div><dt className="inline font-bold">Jezici </dt><dd className="inline">{st.languages}</dd></div>}
        </dl>
      )}

      {/* conditions */}
      <div className="mt-3 flex flex-wrap gap-1">
        {CONDITIONS.map((k) => {
          const on = conds.includes(k);
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => up((x) => ({ ...x, cond: { ...x.cond, [c.key]: on ? conds.filter((y) => y !== k) : [...conds, k] } }))}
              className={`min-h-8 rounded-full border px-2.5 text-xs ${on ? "border-danger-line bg-danger-bg font-bold" : "border-line text-muted"}`}>{k}</button>
          );
        })}
      </div>

      {sections.map((sec) => (
        <section key={sec} className="mt-4">
          <h3 className="border-b border-line pb-1 text-xs font-bold uppercase tracking-[0.12em] text-accent">{SECTION_LABEL[sec] ?? sec}</h3>
          <ul className="mt-1 flex flex-col">
            {lines.filter((l) => l.section === sec).map((l, i) => <Line key={i} c={c} l={l} s={s} up={up} adv={adv} doRoll={doRoll} />)}
          </ul>
        </section>
      ))}
      {st.notes && <p className="mt-3 text-xs italic text-muted">{st.notes}</p>}
    </article>
  );
}

function Line({ c, l, s, up, adv, doRoll }: {
  c: SheetCreature; l: SheetLine; s: State; up: (f: (x: State) => State) => void; adv: Advantage;
  doRoll: (who: string, label: string, expr: string, o?: { adv?: Advantage; crit?: boolean; tone?: "damage" | "heal" | "plain" }) => Promise<unknown>;
}) {
  const id = `${c.key}|${l.title}`;
  const used = s.used[id] ?? 0;
  const spent = !!s.spent[id];
  const hit = l.rolls.find((r) => r.kind === "hit");
  const dmg = l.rolls.find((r) => r.kind === "damage");
  return (
    <li className={`border-b border-line/50 py-2 last:border-0 ${spent ? "opacity-60" : ""}`}>
      <p className="text-sm leading-relaxed"><b>{l.title}.</b> <span className="text-soft">{l.text}</span></p>
      {(l.rolls.length > 0 || l.dc || l.uses) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {l.dc && <span className="rounded-lg bg-surface-2 px-2 py-1 text-xs font-bold">DC {l.dc.dc} {l.dc.ability}</span>}
          {hit && <button type="button" onClick={() => doRoll(c.name, `${l.title}: napad`, hit.expression, { adv })} className="h-9 rounded-lg bg-accent px-3 text-sm font-bold text-accent-text">Napad {hit.expression.replace("1d20", "")}</button>}
          {dmg && <button type="button" onClick={() => doRoll(c.name, `${l.title}: ${dmg.label.toLowerCase()}`, dmg.expression, { tone: dmg.label === "Leči" ? "heal" : "damage" })} className="h-9 rounded-lg border border-line px-3 text-sm font-bold">{dmg.label} {dmg.expression}</button>}
          {dmg && hit && <button type="button" onClick={() => doRoll(c.name, `${l.title}: krit`, dmg.expression, { crit: true, tone: "damage" })} className="h-9 rounded-lg border border-line px-2 text-xs">Krit</button>}
          {l.recharge && (spent
            ? <button type="button" onClick={async () => { const r = (await doRoll(c.name, `${l.title}: recharge`, "1d6")) as { total?: number } | null; if (r?.total != null && r.total >= l.recharge!) up((x) => ({ ...x, spent: { ...x.spent, [id]: false } })); }}
                className="h-9 rounded-lg border border-danger-line px-2 text-xs font-bold">Iskorišćeno · baci {l.recharge}–6</button>
            : <button type="button" onClick={() => up((x) => ({ ...x, spent: { ...x.spent, [id]: true } }))} className="h-9 rounded-lg border border-success-line bg-success-bg px-2 text-xs font-bold">Spremno · iskoristi</button>)}
          {l.uses != null && (
            <span className="flex items-center gap-1" aria-label={`${l.uses - used} od ${l.uses} preostalo`}>
              {Array.from({ length: l.uses }, (_, k) => (
                <button key={k} type="button" onClick={() => up((x) => ({ ...x, used: { ...x.used, [id]: k < used ? k : k + 1 } }))}
                  className={`h-7 w-7 rounded-full border ${k < used ? "border-line bg-surface-2" : "border-accent-strong bg-accent"}`} aria-label={k < used ? "Vrati upotrebu" : "Potroši upotrebu"} />
              ))}
              <span className="ml-1 text-xs text-muted">{l.uses - used}/{l.uses}</span>
            </span>
          )}
        </div>
      )}
    </li>
  );
}
