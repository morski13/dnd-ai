"use client";
// Filter chips + character cards (runs in the browser so the chips switch instantly).
import Link from "next/link";
import { useActionState, useState } from "react";
import type { CharacterCard } from "@/lib/characters-data";
import { claimCharacter, type ActionState } from "../campaign-actions";

// Avatar colors, picked by position in the list.
const avatarColors = [
  { bg: "#3A2A18", fg: "#E0913A" },
  { bg: "#1C2E38", fg: "#7FB8D4" },
  { bg: "#22301C", fg: "#9CC97E" },
  { bg: "#2E2036", fg: "#C49AD8" },
];

type Filter = "all" | "mine" | "unclaimed";

export function CharacterList({ characters, userId, isDm }: {
  characters: CharacterCard[];
  userId: string;
  isDm: boolean;
}) {
  const mine = characters.filter((c) => c.ownerId === userId);
  const unclaimed = characters.filter((c) => !c.ownerId);
  const [filter, setFilter] = useState<Filter>(mine.length ? "mine" : "all");

  // Players: only their own characters, and below them any the DM made for them to claim. No filter chips.
  if (!isDm) {
    return (
      <>
        <div className="mt-5 flex flex-col gap-4 md:grid md:grid-cols-2 lg:grid-cols-3">
          {mine.length === 0 && (
            <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted md:col-span-2 lg:col-span-3">
              No characters yet. Make one with <b className="text-soft">+ New</b>, or bring your sheet in with <b className="text-soft">Import PDF</b>.
              {unclaimed.length > 0 && " If your DM made one for you, it's below."}
            </p>
          )}
          {mine.map((c) => (
            <Card key={c.id} c={c} color={avatarColors[characters.indexOf(c) % avatarColors.length]} isMine canClaim={false} />
          ))}
        </div>
        {unclaimed.length > 0 && (
          <>
            <p className="mt-6 text-xs uppercase tracking-[0.12em] text-muted">Made by your DM for a player · tap &quot;This is mine&quot; if it&apos;s yours</p>
            <div className="mt-2 flex flex-col gap-4 md:grid md:grid-cols-2 lg:grid-cols-3">
              {unclaimed.map((c) => (
                <Card key={c.id} c={c} color={avatarColors[characters.indexOf(c) % avatarColors.length]} isMine={false} canClaim />
              ))}
            </div>
          </>
        )}
      </>
    );
  }

  const chips: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "All", count: characters.length },
    { key: "mine", label: "Mine", count: mine.length },
    { key: "unclaimed", label: "Unclaimed", count: unclaimed.length },
  ];
  const shown = filter === "mine" ? mine : filter === "unclaimed" ? unclaimed : characters;

  return (
    <>
      <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setFilter(chip.key)}
            className={`h-11 shrink-0 rounded-full border px-5 text-[15px] ${
              filter === chip.key ? "border-text bg-text font-semibold text-bg" : "border-line text-soft"
            }`}
          >
            {chip.label} <span className="opacity-60">{chip.count}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-4 md:grid md:grid-cols-2 lg:grid-cols-3">
        {shown.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">
            {filter === "mine"
              ? "You haven't made a character yet."
              : "No characters here."}
          </p>
        )}
        {shown.map((c) => (
          <Card
            key={c.id}
            c={c}
            color={avatarColors[characters.indexOf(c) % avatarColors.length]}
            isMine={c.ownerId === userId}
            canClaim={false}
          />
        ))}
      </div>
    </>
  );
}

function classLine(c: CharacterCard) {
  const classes = c.classLevels
    .map((cl) =>
      c.classLevels.length === 1 && cl.subclass
        ? `${cl.class} ${cl.level} (${cl.subclass})`
        : `${cl.class} ${cl.level}`
    )
    .join(" / ");
  return [c.species, classes].filter(Boolean).join(" · ");
}

function Card({ c, color, isMine, canClaim }: {
  c: CharacterCard;
  color: { bg: string; fg: string };
  isMine: boolean;
  canClaim: boolean;
}) {
  const level = c.classLevels.reduce((sum, cl) => sum + (cl.level ?? 0), 0);
  const hp = c.hpCurrent ?? c.hpMax;
  const pct = c.hpMax ? Math.max(0, Math.min(1, (hp ?? 0) / c.hpMax)) : 0;
  const stats = [
    c.ac != null && `AC ${c.ac}`,
    c.speed != null && `Speed ${c.speed}`,
  ].filter(Boolean) as string[];
  const who = isMine ? "You" : c.ownerName ?? (c.playerName ? `${c.playerName} · not claimed` : "Not claimed");

  return (
    <article className="rounded-[18px] border border-line bg-surface p-4 active:border-accent">
      <Link href={`/characters/${c.id}`} className="block">
      <div className="flex items-center gap-4">
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-heading text-3xl font-bold"
          style={{ background: color.bg, color: color.fg }}
        >
          {c.name.charAt(0)}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{c.name}</h2>
          <p className="text-sm text-muted">{classLine(c)}</p>
        </div>
        {level > 0 && (
          <p className="flex shrink-0 flex-col items-center leading-none">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Level</span>
            <span className="font-heading text-3xl font-bold">{level}</span>
          </p>
        )}
      </div>

      {c.hpMax != null && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted">HP</span>
            <span className="text-soft">{hp} / {c.hpMax}{hp === 0 ? " · down" : ""}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg" aria-hidden>
            <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: pct > 0.5 ? "#7fc25b" : pct > 0.25 ? "#e0b04a" : "#e8665a" }} />
          </div>
        </div>
      )}
      {stats.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {stats.map((s) => (
            <p key={s} className="flex h-11 items-center justify-center rounded-xl bg-bg text-sm text-soft">
              {s}
            </p>
          ))}
        </div>
      )}
      </Link>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className={`text-xs ${isMine ? "font-semibold text-accent" : "text-muted"}`}>Played by {who}
          {isMine && c.toConfirm > 0 && <span className="ml-2 rounded-full bg-bg px-2 py-0.5 font-normal text-muted">{c.toConfirm} to confirm</span>}</p>
        {canClaim && <ClaimButton id={c.id} />}
      </div>
    </article>
  );
}

function ClaimButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(claimCharacter, { error: null });
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="characterId" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-xl bg-accent px-4 text-sm font-bold text-accent-text disabled:opacity-60"
      >
        {pending ? "Claiming…" : "This is mine"}
      </button>
      {state.error && <p className="text-xs text-danger">{state.error}</p>}
    </form>
  );
}
