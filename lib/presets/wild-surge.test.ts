import { describe, expect, it } from "vitest";
import { wildSurgeKind, withWildSurge } from "./wild-surge";
import { roll, stats, dieAvg } from "../dice";
import { gwfFor } from "../homebrew";
import { allOptions, planRoll, type SheetCharacter } from "../rules";

const barb = (subclass: string, level = 13) => [{ class: "Barbarian", subclass, level }, { class: "Fighter", level: 1 }];

describe("Wild Surge with nothing to set up", () => {
  it("knows the table from the subclass, or from the other features on the sheet", () => {
    expect(wildSurgeKind(barb("Path of Wild Magic"), [])).toBe("magic");
    expect(wildSurgeKind(barb("Path of the Wild Soul (homebrew / Wild Magic variant)"), [])).toBe("soul");
    expect(wildSurgeKind(barb(""), ["Wild Surge", "Magic Reserves"])).toBe("soul");
    expect(wildSurgeKind(barb(""), [{ name: "Wild Surge [Rage]" }, "Magic Awareness"])).toBe("magic");
    expect(wildSurgeKind(barb("Berserker"), ["Frenzy"])).toBeNull();
    expect(wildSurgeKind(barb("Path of Wild Magic", 2), [])).toBeNull(); // the subclass starts at level 3
  });

  it("adds a Wild Surge that rolls when Rage is used", () => {
    const a = withWildSurge([], barb("Path of Wild Magic"), [], true);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ name: "Wild Surge", kind: "table", trigger_on: "Rage", damage: "1d8", dc_ability: "CON" });
    expect(a[0].table).toHaveLength(8);
    expect(a[0].table!.find((r) => r.name === "Protective lights")!.lasting).toMatchObject({ ac: 1 });
  });

  it("completes a sheet's own Wild Surge (made before) instead of adding a second one", () => {
    const old = { name: "Wild Surge", kind: "table" as const, damage: "1d8", table: [{ min: 4, max: 4, name: "Arcane armor", text: "+2 AC" }] };
    const a = withWildSurge([old], barb("Path of the Wild Soul"), [], true);
    expect(a).toHaveLength(1);
    expect(a[0].trigger_on).toBe("Rage");
    expect(a[0].table![0].lasting).toMatchObject({ ac: 2 });
  });

  it("the surge's options roll a d8 and its rows can be rolled after", () => {
    const c: SheetCharacter = { ability_scores: { STR: 20, CON: 20 }, class_levels: barb("Path of Wild Magic"), proficiencies: {}, spells: {}, attacks: withWildSurge([], barb("Path of Wild Magic"), [], true) };
    const opts = allOptions(c, []);
    expect(planRoll(c, { kind: "use", key: "atk:Wild Surge" }).expression).toBe("1d8");
    expect(opts.find((o) => o.name === "Wild Surge: Bolt of light")).toMatchObject({ kind: "save", save_ability: "CON", damage: "1d6" });
  });
});

describe("Great Weapon Fighting", () => {
  const seq = (...v: number[]) => { let i = 0; return () => v[i++]; };
  it("2014: 1s and 2s are rolled again once and the new roll stays", () => {
    const r = roll("2d6+4", { rng: seq(1, 5, 2), lowDice: "reroll" });
    expect(r.total).toBe(2 + 5 + 4); // the 1 became a 2 (kept, even though low), the 5 stayed
    expect(r.lowDice).toEqual([{ from: 1, to: 2 }]);
  });
  it("2024: 1s and 2s count as 3; d20s are never touched", () => {
    expect(roll("2d6", { rng: seq(1, 2), lowDice: "min3" }).total).toBe(6);
    expect(roll("1d20+5", { rng: seq(1), lowDice: "min3" }).total).toBe(6);
  });
  it("averages for Best moves", () => {
    expect(dieAvg(6, "reroll")).toBeCloseTo(4.1667, 3);
    expect(dieAvg(6, "min3")).toBeCloseTo(4, 5);
    expect(stats("2d6+3", "min3").avg).toBeCloseTo(11);
  });
  it("by the rules only two-handed or versatile melee weapons; the house rule: every melee weapon", () => {
    const c = { features: ["Great Weapon Fighting"], rule_set: "2014" };
    expect(gwfFor(c, { kind: "weapon", name: "Greataxe" })).toBe("reroll");
    expect(gwfFor(c, { kind: "weapon", name: "Morningstar" })).toBeNull();
    expect(gwfFor(c, { kind: "weapon", name: "Moloch's Whip" })).toBeNull();
    expect(gwfFor(c, { kind: "weapon", name: "Longbow", ranged: true, two_hands: true })).toBeNull();
    const house = { ...c, homebrew: { gwf: "all" as const } };
    expect(gwfFor(house, { kind: "weapon", name: "Morningstar" })).toBe("reroll");
    expect(gwfFor({ ...house, rule_set: "2024" }, { kind: "weapon", name: "Moloch's Whip" })).toBe("min3");
    expect(gwfFor({ features: [] }, { kind: "weapon", name: "Greataxe" })).toBeNull(); // no fighting style
  });
  it("planRoll asks for it on damage, not on the attack roll", () => {
    const c = { ability_scores: { STR: 18 }, class_levels: [{ class: "Fighter", level: 1 }], proficiencies: {}, spells: {}, features: ["Great Weapon Fighting"],
      attacks: [{ name: "Greataxe", kind: "weapon" as const, damage: "1d12", ability: "STR" as const, add_mod: true }] } as SheetCharacter;
    expect(planRoll(c, { kind: "damage", key: "atk:Greataxe" }).lowDice).toBe("reroll");
    expect(planRoll(c, { kind: "use", key: "atk:Greataxe" }).lowDice).toBeUndefined();
  });
});

describe("Rage on the damage roll", () => {
  it("a damage roll with Rage on adds Rage's damage to Strength weapons only", () => {
    const c: SheetCharacter = {
      ability_scores: { STR: 28, DEX: 14 }, class_levels: [{ class: "Barbarian", level: 13 }], proficiencies: {}, spells: {},
      attacks: [
        { name: "Moloch's Whip", kind: "weapon", damage: "2d4", ability: "finesse", add_mod: true, extra: [{ dice: "3d10", type: "lightning" }] },
        { name: "Longbow", kind: "weapon", damage: "1d8", ability: "DEX", ranged: true, add_mod: true },
        { name: "Rage", kind: "boost", applies: "str_weapon", damage_bonus: 3 },
      ],
    };
    const p = planRoll(c, { kind: "damage", key: "atk:Moloch's Whip", boosts: ["Rage"] });
    expect(p.expression).toBe("3d10+2d4+12"); // STR +9, Rage +3
    expect(p.source).toBe("Moloch's Whip (Rage)");
    expect(planRoll(c, { kind: "damage", key: "atk:Moloch's Whip" }).expression).toBe("3d10+2d4+9");
    expect(planRoll(c, { kind: "damage", key: "atk:Longbow", boosts: ["Rage"] }).expression).toBe("1d8+2");
  });
});
