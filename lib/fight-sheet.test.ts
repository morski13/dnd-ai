import { describe, expect, it } from "vitest";
import { applyHp, cleanTrackers, expandEntries, readLine, sheetLines, usesIn } from "./fight-sheet";
import type { MonsterAction } from "./encounter/build";

const smilja: MonsterAction[] = [
  { kind: "multiattack", name: "Multiattack", count: 2 },
  { kind: "attack", name: "Suva šaka", bonus: 7, damage: "3d8+2d6", damage_type: "necrotic" },
  { kind: "save", name: "Krađa daha (Recharge 5-6)", dc: 15, damage: "6d8", targets: 2, recharge: 5, save_ability: "CON" },
];

describe("fight sheet", () => {
  it("rolls for a homebrew line matched to its structured action", () => {
    const l = readLine("Actions", "Suva šaka. Melee Spell Attack: +7, reach 5 ft. Hit: 13 (3d8) Necrotic, + 7 (2d6) Necrotic u gluvo doba.", smilja);
    expect(l.title).toBe("Suva šaka");
    expect(l.rolls.map((r) => r.expression)).toEqual(["1d20+7", "3d8+2d6"]);
  });
  it("knows the save DC and the recharge", () => {
    const l = readLine("Actions", "Krađa daha (Recharge 5–6). Constitution Saving Throw: DC 15, svako u kupi od 30 ft. Failure: 27 (6d8) Necrotic.", smilja);
    expect(l.dc).toEqual({ ability: "CON", dc: 15 });
    expect(l.recharge).toBe(5);
    expect(l.rolls.map((r) => r.kind)).toEqual(["damage", "recharge"]);
  });
  it("reads SRD text with no structured action", () => {
    const l = readLine("Actions", "Pistol. Ranged Attack Roll: +5, range 30/90 ft. Hit: 8 (1d10 + 3) Piercing damage.", []);
    expect(l.rolls.map((r) => r.expression)).toEqual(["1d20+5", "1d10+3"]);
    const w = readLine("Traits", "Narodne zaštite. Kad je pogodi glog: 2d6 Radiant i Wis DC 13, na neuspeh beži.", []);
    expect(w.dc).toEqual({ ability: "WIS", dc: 13 });
  });
  it("counts uses per day", () => {
    expect(usesIn("Leptiri umesto mesa (2/dan)")).toBe(2);
    expect(usesIn("Legendary Resistance (3/Day)")).toBe(3);
    expect(usesIn("Recharge 5–6")).toBeNull();
    expect(readLine("Reactions", "Leptiri umesto mesa (2/dan). Okidač: pogodi je napad.", []).uses).toBe(2);
  });
  it("makes one card per creature, keeping the book text", () => {
    const c = expandEntries([{ id: "l", count: 2, side: "enemy", stats: { name: "Roj", ac: 12, hp: 36, init: 2, actions: [] } }], { l: { name: "Roj", ac: 12, hp: 36, init: 2, actions: [], sections: { Traits: ["Roj. Leti."] } } });
    expect(c.map((x) => x.name)).toEqual(["Roj 1", "Roj 2"]);
    expect(c[0].stats.sections?.Traits).toHaveLength(1);
  });
  it("shows structured actions when there's no book text", () => {
    expect(sheetLines({ name: "X", ac: 10, hp: 5, init: 0, actions: [{ kind: "attack", name: "Bite", bonus: 4, damage: "1d6+2" }] })[0].rolls.map((r) => r.expression)).toEqual(["1d20+4", "1d6+2"]);
  });
  it("temporary HP soak damage first", () => {
    expect(applyHp({ hp: 20, temp: 5 }, 30, 8, "damage")).toEqual({ hp: 17, temp: 0 });
    expect(applyHp({ hp: 28, temp: 0 }, 30, 8, "heal")).toEqual({ hp: 30, temp: 0 });
    expect(cleanTrackers([{ name: " Ćupovi ", max: 8 }, { name: "" }])).toEqual([{ name: "Ćupovi", max: 8 }]);
  });
});
