// D&D 5e rules math (from 03-rules-math-reference.md).
// Turns a character's data (+ the spell library) into bonuses, options and dice expressions.
import { spellRule } from "./engine/spells";
import { combine, signed, timesDice } from "./dice";
import { activeToggles, critRules, gwfFor, type Homebrew } from "./homebrew";

export const ABILITIES = ["STR", "DEX", "CON", "INT", "WIS", "CHA"] as const;
export type Ability = (typeof ABILITIES)[number];

export const SKILLS: Record<string, Ability> = {
  Acrobatics: "DEX", "Animal Handling": "WIS", Arcana: "INT", Athletics: "STR", Deception: "CHA",
  History: "INT", Insight: "WIS", Intimidation: "CHA", Investigation: "INT", Medicine: "WIS",
  Nature: "INT", Perception: "WIS", Performance: "CHA", Persuasion: "CHA", Religion: "INT",
  "Sleight of Hand": "DEX", Stealth: "DEX", Survival: "WIS",
};

export type ClassLevel = { class: string; subclass?: string; level: number };
export type ActionType = "action" | "bonus" | "reaction" | "free" | "other";

/** One thing a character can do on their turn: a weapon, a spell, or a class trick ("boost"). */
export type Attack = {
  name: string;
  kind: "weapon" | "spell_attack" | "save" | "heal" | "damage_only" | "boost" | "table" | "roll";
  ability?: Ability | "finesse" | "spell";
  damage?: string;            // dice, e.g. "1d12" or "3d4+3"
  damage_type?: string;
  add_mod?: boolean;          // add the ability modifier to damage/healing
  proficient?: boolean;       // default true
  bonus?: number;             // magic weapon +1 etc.
  range?: string;
  ranged?: boolean;           // ranged weapon (for Sneak Attack)
  save_ability?: Ability;
  half_on_save?: boolean;
  action?: ActionType;        // default: action
  level?: number;             // spell level (0 = cantrip); spends a slot if > 0
  slot?: number;              // (old data) same as level
  per_level?: string;         // extra dice per slot level above `level`
  cantrip_scaling?: boolean;  // dice grow at character levels 5, 11, 17
  resource?: string;          // spends one use of this resource (Rage, Channel Divinity)
  // boosts (Rage, Reckless Attack, Sneak Attack, Steady Aim...)
  applies?: "str_weapon" | "finesse_ranged" | "weapon" | "attack";
  damage_bonus?: number;      // flat extra damage per hit (Rage +2)
  gives_advantage?: boolean;
  once_per_turn?: boolean;
  requires?: string[];        // other boosts that must be active (Frenzy needs Rage + Reckless Attack)
  needs_advantage_or_ally?: boolean; // Sneak Attack
  drawback?: string;
  note?: string;
  damage_only?: boolean;      // (old data) no attack roll
  custom?: boolean;           // the character's own action (homebrew / another book), made in the sheet's Homebrew panel
  // --- the character's own actions only (see lib/homebrew.ts) ---
  table?: TableRow[];         // kind "table": roll `damage` (the table die, "1d8") and look up the row
  trigger_on?: string;        // roll this automatically when a use of this resource is spent (Wild Surge on Rage)
  many?: boolean;             // can hit several creatures at once (an area)
  dc_ability?: Ability;       // save DC = 8 + proficiency + this modifier (instead of the spellcasting ability)
  spend_rolled?: boolean;     // spends as many uses as the roll shows (Magic Reserves: spell levels)
  then?: ThenEffect;          // what happens to me after the roll
  row_of?: string;            // a table row's effect: the table it belongs to (not listed on its own)
  text?: string;              // what a table row does, in words
  // --- weapons from the bag (homebrew items read by lib/items/item-weapon.ts) ---
  extra?: { dice: string; type?: string }[]; // more damage on every hit ("plus 3d10 lightning")
  magical?: boolean;          // counts as magical against "nonmagical" resistances
  item?: boolean;             // made from an equipped item: shown, never saved back
  two_hands?: boolean;        // a melee weapon held in two hands (Two-Handed / Versatile): Great Weapon Fighting
};

/** After a roll: things that happen to the roller. */
export type ThenEffect = {
  temp_hp?: "dealt" | "rolled";   // gain temp HP equal to the damage dealt (all targets) or the roll
  self_damage_x?: number;         // take the roll × this as damage (Magic Reserves: 5 × the d4)
  self_damage_type?: string;
};

/** One line of a roll table. `effect` is rolled like any action when the row comes up (damage, a save, healing…). */
export type TableRow = {
  min: number; max: number; name: string; text?: string;
  /** What stays on you while it lasts (Wild Surge: until the rage ends): put on you as an effect in a running fight. */
  lasting?: { ac?: number; note: string } | null;
  effect?: Pick<Attack, "kind" | "damage" | "damage_type" | "save_ability" | "half_on_save" | "many" | "then" | "add_mod" | "ability"> | null;
};

/** A spell from the library (srd_spells table) or a custom one. */
export type SpellInfo = {
  name: string;
  level: number;
  school: string;
  classes: string[];
  casting_time: string;
  ritual: boolean;
  range: string;
  components: string;
  duration: string;
  concentration: boolean;
  description: string;
  higher_levels: string | null;
  action: ActionType;
  roll?: {
    kind: "spell_attack" | "save" | "heal" | "damage_only";
    damage: string; damage_type?: string; add_mod?: boolean; save_ability?: Ability;
    half_on_save?: boolean; per_level?: string; cantrip_scaling?: boolean; note?: string;
  } | null;
};

export type SpellBook = {
  ability?: Ability;
  slots?: Record<string, number>;      // {"1": 4, "2": 2}
  slots_used?: Record<string, number>;
  known?: string[];                    // spell names
  heal_bonus?: { base: number; per_slot_level: number }; // Disciple of Life: 2 + slot level
  potent_cantrip?: boolean;            // Evoker: cantrips do half damage on a miss / successful save
};

export type SheetCharacter = {
  ability_scores: Partial<Record<Ability, number>>;
  class_levels: ClassLevel[];
  proficiencies: { saves?: Ability[]; skills?: string[]; expertise?: string[] };
  spells: SpellBook;
  attacks: Attack[];
  homebrew?: Homebrew | null;   // this character's own rules (crit range, extra crit dice, toggles)
  rule_set?: "2014" | "2024" | null;
};

export const abilityMod = (score: number) => Math.floor((score - 10) / 2);
export const profBonus = (level: number) => 2 + Math.floor((Math.max(level, 1) - 1) / 4);
export const totalLevel = (cls: ClassLevel[]) => cls.reduce((s, c) => s + (c.level ?? 0), 0);

export function mods(c: SheetCharacter): Record<Ability, number> {
  return Object.fromEntries(ABILITIES.map((a) => [a, abilityMod(c.ability_scores[a] ?? 10)])) as Record<Ability, number>;
}
/** Numbers set by hand on the sheet ("Edit numbers"), added on top of the worked-out ones. */
const hand = (c: SheetCharacter) => c.homebrew?.bonuses ?? {};
export const pb = (c: SheetCharacter) => hand(c).prof ?? profBonus(totalLevel(c.class_levels));
export const saveBonus = (c: SheetCharacter, a: Ability) => mods(c)[a] + (c.proficiencies.saves?.includes(a) ? pb(c) : 0) + (hand(c).saves?.[a] ?? 0);
export function skillBonus(c: SheetCharacter, skill: string) {
  const prof = c.proficiencies.skills?.includes(skill) ? pb(c) : 0;
  const exp = c.proficiencies.expertise?.includes(skill) ? pb(c) : 0;
  return mods(c)[SKILLS[skill]] + prof + exp + (hand(c).skills?.[skill] ?? 0);
}
export const initiative = (c: SheetCharacter) => mods(c).DEX + (hand(c).init ?? 0);
export const spellAbility = (c: SheetCharacter): Ability => c.spells?.ability ?? "INT";
export const spellSaveDC = (c: SheetCharacter) => 8 + mods(c)[spellAbility(c)] + pb(c) + (hand(c).spell_dc ?? 0);
export const spellAttackBonus = (c: SheetCharacter) => mods(c)[spellAbility(c)] + pb(c) + (hand(c).spell_attack ?? 0);

// ---------------------------------------------------------------------------
// Options: everything on the Attacks tab, in one list.
// ---------------------------------------------------------------------------
export type Option = Attack & { key: string; fromSpell?: SpellInfo };

/** Sheet attacks + every known spell that deals damage or heals. Keys stay stable for rolling. */
export function allOptions(c: SheetCharacter, library: SpellInfo[]): Option[] {
  const sheet: Option[] = c.attacks.map((a) => ({
    ...a,
    level: a.level ?? a.slot,
    kind: a.damage_only && a.kind === "weapon" ? "damage_only" : a.kind,
    key: `atk:${a.name}`,
  }));
  // each table row with something to roll is an option of its own, reached only through the table
  for (const a of c.attacks) {
    if (a.kind !== "table") continue;
    for (const r of a.table ?? []) {
      if (!r.effect || !r.effect.kind) continue;
      sheet.push({
        ...r.effect, name: `${a.name}: ${r.name}`, key: rowKey(a.name, r.min), row_of: a.name, custom: true,
        action: "free", dc_ability: a.dc_ability, text: r.text,
      } as Option);
    }
  }
  const taken = new Set(sheet.map((o) => o.name));
  const byName = new Map(library.map((s) => [s.name, s]));
  const spells: Option[] = [];
  for (const name of c.spells?.known ?? []) {
    const s = byName.get(name);
    if (!s || taken.has(name)) continue;
    // what the spell does beyond its dice: a save with no damage (Hold Person), no damage on casting (Web)
    const rule = spellRule(s);
    const roll = rule?.noCastDamage ? null : s.roll;
    const saveOnly = !roll && rule?.save ? rule.save : null;
    spells.push({
      key: `spell:${name}`, name, fromSpell: s, level: s.level, ability: "spell", action: s.action,
      kind: saveOnly ? "save" : roll?.kind ?? "boost", damage: roll?.damage, damage_type: roll?.damage_type,
      add_mod: roll?.add_mod ?? false, save_ability: saveOnly ?? roll?.save_ability, half_on_save: roll?.half_on_save,
      per_level: roll?.per_level, cantrip_scaling: roll?.cantrip_scaling, range: s.range, note: roll?.note,
    });
  }
  return [...sheet, ...spells];
}

export const isRollable = (o: Attack) => !!o.damage || o.kind === "heal";
export const rowKey = (table: string, min: number) => `atk:${table}#${min}`;
/** The row of a table that a total lands on. */
export const tableRow = (o: Attack, total: number) => (o.table ?? []).find((r) => total >= r.min && total <= r.max) ?? null;
/** Save DC of an option: 8 + proficiency + its own ability (homebrew), else the spell save DC. */
export const saveDCFor = (c: SheetCharacter, o: Attack) => (o.dc_ability ? 8 + pb(c) + mods(c)[o.dc_ability] : spellSaveDC(c));
export const actionOf = (o: Attack): ActionType => o.action ?? (o.kind === "boost" ? "free" : "action");

/** The modifier an option uses (STR, DEX, better of the two for finesse, or the spellcasting ability). */
export function abilityModFor(c: SheetCharacter, o: Attack) {
  const m = mods(c);
  if (o.ability === "finesse") return Math.max(m.STR, m.DEX);
  if (o.ability === "spell") return m[spellAbility(c)];
  return o.ability ? m[o.ability] : 0;
}

export function attackBonus(c: SheetCharacter, o: Attack) {
  if (o.kind === "spell_attack") return spellAttackBonus(c) + (o.bonus ?? 0);
  return abilityModFor(c, o) + (o.proficient === false ? 0 : pb(c)) + (o.bonus ?? 0);
}

/** Damage (or healing) dice at a given slot level, e.g. "1d12+3", Cure Wounds at level 2 → "4d8+3". */
export function damageExpression(c: SheetCharacter, o: Attack, slotLevel?: number) {
  if (!o.damage) return "0";
  let dice = o.damage;
  const level = o.level ?? 0;
  if (o.cantrip_scaling && level === 0) {
    const lvl = totalLevel(c.class_levels);
    dice = timesDice(dice, 1 + (lvl >= 5 ? 1 : 0) + (lvl >= 11 ? 1 : 0) + (lvl >= 17 ? 1 : 0));
  }
  const extraLevels = slotLevel && level > 0 ? Math.max(0, slotLevel - level) : 0;
  const parts = [dice];
  if (o.per_level) for (let i = 0; i < extraLevels; i++) parts.push(o.per_level);
  let flat = (o.add_mod ? abilityModFor(c, o) : 0) + (o.bonus && o.kind !== "spell_attack" ? o.bonus : 0);
  if (o.kind === "heal" && level > 0 && c.spells?.heal_bonus) {
    flat += c.spells.heal_bonus.base + c.spells.heal_bonus.per_slot_level * (slotLevel ?? level);
  }
  if (flat) parts.push(String(flat));
  for (const x of o.extra ?? []) parts.push(x.dice);
  for (const t of activeToggles(c.homebrew, o)) parts.push(t.damage);
  return combine(...parts);
}

/** Every damage type an option deals: its own, extra item damage, active toggles ("slashing + lightning"). */
export function damageTypesOf(c: SheetCharacter, o: Attack): string[] {
  return [o.damage_type, ...(o.extra ?? []).map((x) => x.type), ...activeToggles(c.homebrew, o).map((t) => t.damage_type)]
    .filter((t, i, a): t is string => !!t && a.indexOf(t) === i);
}

/** Damage written out per type for the sheet: "2d4+3 slashing + 3d10 lightning" (the roll itself is one total). */
export function damageText(c: SheetCharacter, o: Attack, slotLevel?: number) {
  if (!o.extra?.length) return `${damageExpression(c, o, slotLevel)} ${o.damage_type ?? ""}`.trim();
  const main = damageExpression(c, { ...o, extra: [] }, slotLevel);
  return [`${main} ${o.damage_type ?? ""}`.trim(), ...o.extra.map((x) => `${x.dice} ${x.type ?? ""}`.trim())].join(" + ");
}

/** A melee weapon swung with Strength: STR weapons, and finesse weapons when STR is the better modifier (Rage, Reckless Attack). */
export const isStrWeapon = (c: SheetCharacter, o: Attack) =>
  o.kind === "weapon" && !o.ranged && (o.ability === "STR" || (o.ability === "finesse" && mods(c).STR >= mods(c).DEX));

/** Does this boost help this attack? (Rage: Strength weapons; Sneak Attack: finesse or ranged; …) */
export function boostAppliesTo(c: SheetCharacter, b: Attack, main: Attack) {
  switch (b.applies) {
    case "str_weapon": return isStrWeapon(c, main);
    case "finesse_ranged": return main.kind === "weapon" && (main.ability === "finesse" || !!main.ranged || main.ability === "DEX");
    case "weapon": return main.kind === "weapon";
    case "attack": return main.kind === "weapon" || main.kind === "spell_attack";
    default: return false;
  }
}

/** Flat damage from boosts that are on (Rage +3), for this attack: [name, amount] each. */
export function boostDamage(c: SheetCharacter, o: Attack, on: string[] | undefined): [string, number][] {
  if (!Array.isArray(on) || !on.length) return [];
  const names = new Set(on.map((n) => n.toLowerCase()));
  return c.attacks.filter((b) => b.kind === "boost" && b.damage_bonus && names.has(b.name.toLowerCase()) && boostAppliesTo(c, b, o))
    .map((b) => [b.name, b.damage_bonus!]);
}

/** Great Weapon Fighting on this option's damage dice (the sheet's features come along at runtime). */
export const lowDiceFor = (c: SheetCharacter, o: Attack) => gwfFor(c as SheetCharacter & { features?: (string | { name: string })[] }, o);

/** What the big button on an option shows: "+5", "DC 13", "2d4+3" or "Use". */
export function optionButtonLabel(c: SheetCharacter, o: Attack) {
  if (o.kind === "save") return `DC ${saveDCFor(c, o)}`;
  if (o.kind === "table") return o.damage ?? "Roll";
  if (o.kind === "roll") return o.damage ?? "Roll";
  if (o.kind === "weapon" || o.kind === "spell_attack") return signed(attackBonus(c, o));
  if (o.kind === "heal" || o.kind === "damage_only") return damageExpression(c, o, o.level);
  if (o.kind === "boost" && o.damage) return damageExpression(c, o);
  return "Use";
}

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------
export function slotsLeft(c: SheetCharacter, level: number) {
  const max = c.spells?.slots?.[String(level)] ?? 0;
  return Math.max(0, max - (c.spells?.slots_used?.[String(level)] ?? 0));
}
/** Lowest slot level >= `minLevel` that still has a slot, or null. */
export function lowestFreeSlot(c: SheetCharacter, minLevel: number): number | null {
  for (let l = Math.max(1, minLevel); l <= 9; l++) if (slotsLeft(c, l) > 0) return l;
  return null;
}

// ---------------------------------------------------------------------------
// Roll requests: what the player tapped. The server turns them into a roll.
// ---------------------------------------------------------------------------
export type RollRequest =
  | { kind: "ability"; ability: Ability }
  | { kind: "save"; ability: Ability }
  | { kind: "skill"; skill: string }
  | { kind: "initiative" }
  | { kind: "use"; key: string; slot?: number; ac?: number }                  // tap the option's main button (ac: the target's AC typed on the sheet)
  | { kind: "damage"; key: string; slot?: number; parentRollId?: string; boosts?: string[] };   // follow-up damage (boosts: the ones on now, Rage)

export type RollPlan = {
  rollType: "check" | "save" | "initiative" | "attack" | "damage" | "heal" | "save_dc" | "other";
  source: string;
  expression: string;   // "" when there's nothing to roll (save DC, casting a utility spell, using Rage)
  d20: boolean;         // advantage applies
  ability?: Ability;
  dc?: number;
  damageType?: string;
  spellSlot?: number;   // slot spent (for spells with level > 0)
  resource?: string;    // resource spent
  followUp?: boolean;   // offer a damage roll next
  critOn?: number;      // attack: lowest natural d20 that crits (Improved Critical: 19)
  critExtra?: string;   // damage: extra dice on a critical hit (Brutal Critical: "1d8")
  critMode?: "dice" | "double"; // damage: how a crit works for this character (the rules, or double what the dice rolled)
  lowDice?: "reroll" | "min3";  // damage: Great Weapon Fighting (2014 reroll 1s and 2s, 2024 they count as 3)
};

export function planRoll(c: SheetCharacter, req: RollRequest, library: SpellInfo[] = []): RollPlan {
  const d20 = (bonus: number) => `1d20${signed(bonus)}`;
  if ((req.kind === "ability" || req.kind === "save") && !ABILITIES.includes(req.ability)) throw new Error("Unknown ability");
  switch (req.kind) {
    case "ability":
      return { rollType: "check", source: `${req.ability} check`, expression: d20(mods(c)[req.ability]), d20: true, ability: req.ability };
    case "save":
      return { rollType: "save", source: `${req.ability} save`, expression: d20(saveBonus(c, req.ability)), d20: true, ability: req.ability };
    case "skill":
      if (!(req.skill in SKILLS)) throw new Error("Unknown skill");
      return { rollType: "check", source: req.skill, expression: d20(skillBonus(c, req.skill)), d20: true, ability: SKILLS[req.skill] };
    case "initiative":
      return { rollType: "initiative", source: "Initiative", expression: d20(initiative(c)), d20: true, ability: "DEX" };
    case "use":
    case "damage": {
      const o = allOptions(c, library).find((x) => x.key === req.key);
      if (!o) throw new Error("Unknown attack or spell");
      const level = o.level ?? 0;
      let slot: number | undefined;
      if (level > 0) {
        slot = req.slot ?? (req.kind === "use" ? lowestFreeSlot(c, level) ?? undefined : level);
        if (slot === undefined) throw new Error(`No spell slots left for ${o.name}`);
        if (slot < level || slot > 9) throw new Error("That slot is too low for this spell");
        if (req.kind === "use" && slotsLeft(c, slot) === 0) throw new Error(`No level ${slot} slots left`);
      }
      const spend = req.kind === "use" ? { spellSlot: slot, resource: o.resource } : { spellSlot: slot };
      const isHeal = o.kind === "heal";
      if (req.kind === "damage" || isHeal || o.kind === "damage_only" || (o.kind === "boost" && o.damage)) {
        if (!o.damage) throw new Error(`${o.name} has no damage to roll`);
        // Brutal Critical: extra weapon dice on a melee weapon crit (the first die of the weapon's damage)
        const cr = critRules(c);
        const brutal = cr.extra;
        const die = o.damage.match(/d(\d+)/)?.[1];
        const critExtra = brutal > 0 && o.kind === "weapon" && !o.ranged && die ? `${brutal}d${die}` : undefined;
        const types = damageTypesOf(c, o);
        const onNow = req.kind === "damage" ? boostDamage(c, o, req.boosts) : [];
        const withBoosts = onNow.length ? combine(damageExpression(c, o, slot), String(onNow.reduce((a, [, n]) => a + n, 0))) : damageExpression(c, o, slot);
        return {
          rollType: isHeal ? "heal" : "damage", source: onNow.length ? `${o.name} (${onNow.map(([n]) => n).join(", ")})` : o.name, expression: withBoosts,
          d20: false, damageType: types.join(" + ") || undefined, critExtra, critMode: cr.mode,
          ...(req.kind === "damage" && lowDiceFor(c, o) ? { lowDice: lowDiceFor(c, o)! } : {}),
          ...spend, ...(req.kind === "damage" ? { resource: undefined } : {}),
        };
      }
      if (o.kind === "save") {
        return { rollType: "save_dc", source: o.name, expression: "", d20: false, ability: o.save_ability ?? "DEX", dc: saveDCFor(c, o), followUp: !!o.damage, ...spend };
      }
      // a roll table (Wild Surge) or a plain roll (Magic Reserves' d4): rolled and logged, nothing applied
      if (o.kind === "table" || o.kind === "roll") {
        if (!o.damage) throw new Error(`${o.name} has no dice to roll`);
        return { rollType: "other", source: o.name, expression: o.damage, d20: false, ...spend };
      }
      if (o.kind === "weapon" || o.kind === "spell_attack") {
        return { rollType: "attack", source: o.name, expression: d20(attackBonus(c, o)), d20: true, followUp: !!o.damage, critOn: critRules(c).range, ...spend };
      }
      // A boost or utility spell: nothing to roll, but it's logged (and spends its slot/resource).
      return { rollType: "other", source: o.name, expression: "", d20: false, ...spend };
    }
  }
}
