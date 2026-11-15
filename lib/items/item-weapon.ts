// Reads a homebrew (campaign) item's own words and turns it into an attack, like a library weapon.
// "2d4 (slashing damage) + 3d10 (lightning damage)", "Hit: 13 (2d4 + 8) slashing damage plus 11 (2d10) lightning damage",
// "reach 30 ft.", "+1 bonus to attack and damage rolls", "DC 24 Strength saving throw or be pulled…".
// The character's own numbers are used for to-hit and damage (ability + proficiency), like every other weapon;
// a monster's "+15 to hit" or "(2d4 + 8)" in the text is someone else's numbers and is left out.
// Pure (tested). Read again every time the sheet loads, so editing the item, equipping, attuning or levelling up shows at once.
import type { Attack } from "../rules";
import { DAMAGE_TYPES } from "../homebrew";

export type ItemText = {
  name: string; kind: string; rarity?: string | null; attunement?: boolean;
  summary?: string | null; description?: string | null;
};
/** A library weapon (srd_items row with kind "weapon"). */
export type BaseWeapon = {
  name: string;
  data: { damage?: string; type?: string; props?: string[]; range?: { normal?: number; long?: number } } | null;
};
export type DamagePart = { dice: string; type?: string };

export type ItemWeapon = {
  attack: Attack;
  base: string | null;      // the library weapon it works like ("Whip")
  notes: string[];          // what the reader decided, for the item card
};

const TYPES = DAMAGE_TYPES.join("|");
// "2d4 (slashing damage)", "13 (2d4 + 8) slashing damage", "1d6 fire", "an extra 2d6 damage" (no type: the weapon's own)
const PART = new RegExp(`(\\d+d\\d+)(?:\\s*[+\\-−]\\s*\\d+)?\\s*\\)?\\s*\\(?\\s*(?:(${TYPES})\\b|damage\\b)`, "gi");
// sentences whose damage only happens sometimes (not on every hit)
const SOMETIMES = /\b(if|unless|against|roll a 20|critical|charges?|regains?|once per|spend|expend)\b|\bwhen you hit an? (?!creature|target)\w+/i;

const sentences = (t: string) => t.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z])/);

/** Damage parts in a piece of text, in order ("2d4 slashing", "3d10 lightning"). */
export function damageParts(text: string | null | undefined): DamagePart[] {
  const out: DamagePart[] = [];
  for (const m of (text ?? "").matchAll(PART)) {
    const dice = m[1].toLowerCase();
    const n = Number(dice.split("d")[0]), s = Number(dice.split("d")[1]);
    if (!n || n > 40 || ![4, 6, 8, 10, 12, 20, 100].includes(s)) continue;
    out.push({ dice, ...(m[2] ? { type: m[2].toLowerCase() } : {}) });
  }
  return out;
}

/** The damage written in the description: the "Hit:" line of a stat block, or every sentence that always applies. */
function descriptionParts(description: string): DamagePart[] {
  const hit = description.match(/\bHit:\s*([^]*?)(?:\.\s|$)/i);
  if (hit) return damageParts(hit[1]);
  return sentences(description).filter((x) => !SOMETIMES.test(x)).flatMap(damageParts);
}

const same = (a: DamagePart[], b: DamagePart[]) =>
  a.length === b.length && a.every((x, i) => x.dice === b[i].dice && (x.type ?? "") === (b[i].type ?? ""));
const show = (p: DamagePart[]) => p.map((x) => `${x.dice}${x.type ? ` ${x.type}` : ""}`).join(" + ");

const wordsOf = (name: string) => {
  const comma = name.split(",").map((x) => x.trim());
  return [name, ...(comma.length === 2 ? [`${comma[1]} ${comma[0]}`] : [])];
};
const has = (text: string, name: string) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?\\b`, "i").test(text);

/** The library weapon an item is built on: its name ("Moloch's Whip" → Whip), else "Weapon (Whip)" in its text. Longest name wins. */
export function findBaseWeapon(item: ItemText, weapons: BaseWeapon[]): BaseWeapon | null {
  const sorted = [...weapons].sort((a, b) => b.name.length - a.name.length);
  const text = `${item.summary ?? ""} ${(item.description ?? "").slice(0, 200)}`;
  for (const where of [item.name, (text.match(/weapon\s*\(([^)]*)\)/i)?.[1] ?? "")]) {
    if (!where) continue;
    const hit = sorted.find((w) => wordsOf(w.name).some((n) => has(where, n)));
    if (hit) return hit;
  }
  return null;
}

/** Can this item be swung, shot or thrown? A weapon kind, a library weapon inside it, or a "Weapon Attack" in its text. */
export function looksLikeWeapon(item: ItemText, base: BaseWeapon | null) {
  return item.kind === "weapon" || !!base || /weapon attack|attack roll/i.test(`${item.summary ?? ""} ${item.description ?? ""}`);
}

/**
 * The attack an equipped homebrew item gives, or null when it isn't a weapon or has no damage to roll.
 * `attuned`: an item that needs attunement only works as a plain weapon until you attune to it.
 */
export function readItemWeapon(item: ItemText, base: BaseWeapon | null, attuned: boolean): ItemWeapon | null {
  if (!looksLikeWeapon(item, base)) return null;
  const description = item.description ?? "";
  const all = `${item.summary ?? ""}\n${description}`;
  const notes: string[] = [];

  // damage: the item's damage line wins; the description is used when the line has no dice
  const fromLine = damageParts(item.summary);
  const fromText = descriptionParts(description);
  let parts = fromLine.length ? fromLine : fromText;
  if (fromLine.length && fromText.length && !same(fromLine, fromText)) {
    notes.push(`The damage line says ${show(fromLine)} but the description says ${show(fromText)}: the damage line is used.`);
  }
  const baseType = base?.data?.type?.toLowerCase();
  if (!parts.length && base?.data?.damage) parts = [{ dice: base.data.damage, type: baseType }];
  if (!parts.length) return null;
  parts = parts.map((p) => ({ ...p, type: p.type ?? parts.find((x) => x.type)?.type ?? baseType }));

  const magicWorks = !item.attunement || attuned;
  if (!magicWorks) notes.push("Needs attunement: until you attune, it's only a plain weapon.");
  const [main, ...more] = magicWorks ? parts : [base?.data?.damage ? { dice: base.data.damage, type: baseType } : parts[0]];

  // how it's held and how far it reaches
  const props = (base?.data?.props ?? []).map((p) => p.toLowerCase());
  const thrown = props.includes("thrown") || /\bthrown\b/i.test(all);
  const ranged = /ranged weapon attack/i.test(all) || (!/melee weapon attack/i.test(all) && !!base?.data?.range?.long && !thrown);
  const finesse = props.includes("finesse") || /\bfinesse\b/i.test(all);
  // held in two hands (Great Weapon Fighting): the base weapon says so, or the item's own text ("Two-handed.")
  const twoHands = !ranged && (props.some((p) => p === "two-handed" || p === "versatile") || /\btwo[- ]handed\b|\bversatile\b|\bin two hands\b/i.test(all));
  const reach = Number(all.match(/reach (\d+)\s*(?:ft|feet)/i)?.[1] ?? 0);
  const pair = all.match(/range (\d+)\s*\/\s*(\d+)/i);
  const range = reach > 5 ? `reach ${reach} ft`
    : props.includes("reach") ? "reach 10 ft"
    : pair ? `${pair[1]}/${pair[2]} ft`
    : base?.data?.range?.long ? `${base.data.range.normal}/${base.data.range.long} ft` : undefined;

  // a magic bonus ("+1 bonus to attack and damage rolls", "Longsword +2"); a stat block's "+15 to hit" is not one
  const bonus = magicWorks ? Number(all.match(/\+(\d)\s+bonus to attack/i)?.[1] ?? item.name.match(/\+(\d)\b/)?.[1] ?? 0) : 0;
  if (/\+\d+ to hit/i.test(description)) notes.push("The to-hit and flat damage in the text are left out: your own ability and proficiency are used, like any weapon.");

  // what else a hit does (a save, being pulled or knocked down), shown on the attack
  const rider = magicWorks ? sentences(description).find((x) => /saving throw|knocked prone|pulled|pushed/i.test(x) && !/\bHit:/i.test(x)) : undefined;
  const note = rider ? rider.replace(/saving throw/gi, "save").replace(/\s+/g, " ").trim().slice(0, 160) : undefined;

  const magical = magicWorks && (!!item.rarity || item.kind === "magic" || bonus > 0 || more.length > 0);
  return {
    base: base?.name ?? null,
    notes,
    attack: {
      name: item.name, kind: "weapon", damage: main.dice, damage_type: main.type, add_mod: true,
      ability: finesse ? "finesse" : ranged ? "DEX" : "STR", ranged,
      ...(range ? { range } : {}), ...(bonus ? { bonus } : {}), ...(more.length ? { extra: more } : {}),
      ...(magical ? { magical: true } : {}), ...(note ? { note } : {}), item: true,
      ...(twoHands ? { two_hands: true } : {}),
    },
  };
}

/** One line for the item card: what the Attacks tab will show when it's equipped. */
export function itemWeaponLine(w: ItemWeapon): string {
  const a = w.attack;
  const dmg = [`${a.damage}${a.bonus ? `+${a.bonus}` : ""} + ${a.ability === "finesse" ? "STR or DEX" : a.ability}${a.damage_type ? ` ${a.damage_type}` : ""}`,
    ...(a.extra ?? []).map((x) => `${x.dice}${x.type ? ` ${x.type}` : ""}`)].join(" + ");
  return [w.base ? `works like a ${w.base}` : null, a.ability === "finesse" ? "finesse" : null, a.two_hands ? "two-handed" : null, a.range, a.bonus ? `+${a.bonus} to hit` : null, dmg]
    .filter(Boolean).join(" · ");
}
