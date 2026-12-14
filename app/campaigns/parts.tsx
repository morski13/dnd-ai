"use client";
import { WhatsAppShare } from "../components/whatsapp-share";
import { useActionState, useState, useTransition } from "react";
import type { MyCampaign } from "@/lib/campaigns-data";
import { createCampaign, leaveCampaign, newInviteCode, setOneShot, switchCampaign, type ActionState, type OpenAt } from "../campaign-actions";

const ROLE: Record<string, string> = { dm: "DM", co_dm: "Co-DM", player: "Player" };
const RULES: Record<string, string> = { "2024": "2024 rules", "2014": "2014 rules", mixed: "2014 + 2024" };
type Filter = "all" | "campaigns" | "one_shots";

/** Your campaigns and one-shots: pick one to build (prep) or to play. */
export function CampaignList({ list }: { list: MyCampaign[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shots = list.filter((c) => c.oneShot).length;
  const shown = list.filter((c) => filter === "all" || (filter === "one_shots") === c.oneShot);
  const chips: { key: Filter; label: string; n: number }[] = [
    { key: "all", label: "All", n: list.length }, { key: "campaigns", label: "Campaigns", n: list.length - shots }, { key: "one_shots", label: "One-shots", n: shots },
  ];
  return (
    <>
      {shots > 0 && shots < list.length && (
        <div className="mt-5 flex gap-1.5" role="group" aria-label="Show">
          {chips.map((c) => (
            <button key={c.key} type="button" aria-pressed={filter === c.key} onClick={() => setFilter(c.key)}
              className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${filter === c.key ? "border-accent bg-accent-surface font-bold text-accent" : "border-line text-soft"}`}>
              {c.label}<span className="text-xs text-muted">{c.n}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="mt-4 flex flex-col gap-3 md:grid md:grid-cols-2">{shown.map((c, i) => <Item key={c.id} c={c} i={i} />)}</ul>
    </>
  );
}

function Item({ c, i }: { c: MyCampaign; i: number }) {
  const [pending, start] = useTransition();
  const [going, setGoing] = useState<OpenAt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState(c.inviteCode);
  const [oneShot, setShot] = useState(c.oneShot);
  const [sure, setSure] = useState(false);
  const dm = c.role === "dm" || c.role === "co_dm";
  const open = (at: OpenAt) => { setGoing(at); start(async () => { const r = await switchCampaign(c.id, at); if (r?.error) { setError(r.error); setGoing(null); } }); };
  // what "build" and "play" mean depends on who you are here
  const build = dm ? { at: "build" as const, label: "Build", sub: "Notes, NPCs, map" } : { at: "characters" as const, label: "Build", sub: "Your character" };
  const play = dm ? { at: "screen" as const, label: "Play", sub: "DM screen" } : { at: "play" as const, label: "Play", sub: "Join the table" };
  return (
    <li className={`animate-rise flex flex-col rounded-2xl border p-4 ${c.active ? "border-accent bg-accent-surface" : "border-line bg-surface"}`} style={{ "--i": i } as React.CSSProperties}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${oneShot ? "bg-[#3a2416] text-[#f2a56b]" : "bg-[#1d2a30] text-[#7fc0dd]"}`}>
              {oneShot ? "One-shot" : "Campaign"}
            </span>
            {c.active && <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-accent-text">Open now</span>}
          </div>
          <p className="mt-1.5 font-heading text-xl font-bold leading-tight">{c.name}</p>
          <p className="mt-0.5 text-sm text-muted">{ROLE[c.role] ?? c.role} · {RULES[c.rules] ?? c.rules} · {c.party} character{c.party === 1 ? "" : "s"}{c.home ? ` · ${c.home}` : ""}</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {[build, play].map((b, k) => (
          <button key={b.at} type="button" disabled={pending} onClick={() => open(b.at)}
            className={`flex h-14 flex-col items-center justify-center rounded-xl text-sm font-bold ${k === 1 ? "bg-accent text-accent-text" : "border border-line bg-bg text-text"}`}>
            {going === b.at ? "Opening…" : b.label}
            <span className={`text-[11px] font-normal ${k === 1 ? "text-accent-text/80" : "text-muted"}`}>{b.sub}</span>
          </button>
        ))}
      </div>

      {(code || dm) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3">
          {code && <>
            <p className="text-xs text-muted">Invite code</p>
            <p className="font-heading text-lg font-bold tracking-[0.2em] text-accent">{code}</p>
            <button type="button" disabled={pending} onClick={() => start(async () => { const r = await newInviteCode(c.id); if ("error" in r) setError(r.error); else setCode(r.code); })}
              className="inline-flex min-h-10 items-center px-1 text-xs text-muted underline">New code</button>
            <WhatsAppShare text={`Join our D&D ${oneShot ? "one-shot" : "campaign"} "${c.name}"! Make an account at {link} and enter the invite code ${code}`} />
          </>}
          {c.role === "dm" && (
            <button type="button" disabled={pending} onClick={() => start(async () => { const r = await setOneShot(c.id, !oneShot); if ("error" in r) setError(r.error); else setShot(!oneShot); })}
              className="ml-auto inline-flex min-h-10 items-center px-1 text-xs text-muted underline">{oneShot ? "Make it a campaign" : "Make it a one-shot"}</button>
          )}
        </div>
      )}
      {c.role === "player" && (
        <button type="button" disabled={pending} onClick={() => (sure ? start(async () => { const r = await leaveCampaign(c.id); if (r?.error) setError(r.error); }) : setSure(true))}
          className={`mt-2 inline-flex min-h-10 items-center text-left text-xs ${sure ? "font-bold text-danger" : "text-muted underline"}`}>{sure ? "Sure? Your characters stay in the campaign, unclaimed. Tap to leave." : "Leave campaign"}</button>
      )}
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
    </li>
  );
}

export function NewCampaignForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createCampaign, { error: null });
  const [kind, setKind] = useState<"campaign" | "one_shot">("campaign");
  const f = "h-12 w-full rounded-xl border border-line bg-bg px-4 text-[15px] outline-none focus:border-accent";
  const opt = "flex cursor-pointer flex-col items-start rounded-xl border border-line px-3 py-2.5 text-left has-[:checked]:border-accent has-[:checked]:bg-accent-surface";
  return (
    <form action={action} className="mt-4 flex flex-col gap-3">
      <fieldset className="text-sm text-soft">
        <legend>What are you starting?</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <label className={opt}>
            <input type="radio" name="kind" value="campaign" checked={kind === "campaign"} onChange={() => setKind("campaign")} className="sr-only" />
            <span className="font-bold text-text">Campaign</span><span className="text-xs text-muted">Many sessions, the party grows</span>
          </label>
          <label className={opt}>
            <input type="radio" name="kind" value="one_shot" checked={kind === "one_shot"} onChange={() => setKind("one_shot")} className="sr-only" />
            <span className="font-bold text-text">One-shot</span><span className="text-xs text-muted">One evening, ready-made characters</span>
          </label>
        </div>
      </fieldset>
      <label className="text-sm text-soft">Name<input name="name" required maxLength={80} placeholder={kind === "one_shot" ? "Gluvo doba" : "The Sunken Throne"} className={`${f} mt-1`} /></label>
      <label className="text-sm text-soft">{kind === "one_shot" ? "Where it happens" : "Home base"} (optional)<input name="home" maxLength={80} placeholder={kind === "one_shot" ? "Gluvi Do" : "Port Ashby"} className={`${f} mt-1`} /></label>
      <fieldset className="text-sm text-soft">
        <legend>Rules</legend>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {(["2024", "2014", "mixed"] as const).map((r) => (
            <label key={r} className="flex h-11 cursor-pointer items-center justify-center rounded-xl border border-line text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-surface has-[:checked]:font-bold has-[:checked]:text-accent">
              <input type="radio" name="rules" value={r} defaultChecked={r === "2024"} className="sr-only" />{r === "mixed" ? "Both" : r}
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && <p className="rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm text-danger">{state.error}</p>}
      <button disabled={pending} className="h-12 rounded-xl bg-accent text-[15px] font-bold text-accent-text">{pending ? "Starting…" : kind === "one_shot" ? "Start one-shot" : "Start campaign"}</button>
    </form>
  );
}
