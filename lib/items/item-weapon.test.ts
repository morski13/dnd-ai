import { describe, expect, it } from "vitest";
import { damageParts, findBaseWeapon, itemWeaponLine, readItemWeapon } from "./item-weapon";
import { gearAttacks, homebrewWeapons, type HomebrewItemRow, type LibWeaponRow } from "./item-weapon-rows";
import { allOptions, attackBonus, damageExpression, damageText, planRoll, type SheetCharacter } from "../rules";
import { reachOf } from "../engine/space";

const WEAPONS: LibWeaponRow[] = [
  { id: "2024:whip", name: "Whip", data: { damage: "1d4", type: "Slashing", props: ["Finesse", "Reach"], range: { normal: 5 } } },
  { id: "2024:longsword", name: "Longsword", data: { damage: "1d8", type: "Slashing", props: ["Versatile"], range: { normal: 5 } } },
  { id: "2024:sword", name: "Shortsword", data: { damage: "1d6", type: "Piercing", props: ["Finesse", "Light"], range: { normal: 5 } } },
  { id: "2024:longbow", name: "Longbow", data: { damage: "1d8", type: "Piercing", props: ["Ammunition", "Heavy", "Two-Handed"], range: { normal: 150, long: 600 } } },
  { id: "2024:crossbow-light", name: "Crossbow, Light", data: { damage: "1d8", type: "Piercing", props: ["Ammunition", "Loading", "Two-Handed"], range: { normal: 80, long: 320 } } },
  { id: "2014:whip", name: "Whip", data: { damage: "1d4", type: "Slashing", props: ["Finesse", "Reach"], range: { normal: 5 } } },
];

// the user's item, as written in the app (2026-11-15)
const MOLOCH: HomebrewItemRow = {
  id: "11111111-1111-1111-1111-111111111111", name: "Moloch's Whip", kind: "weapon", rarity: "Rare", attunement: false,
  summary: "2d4 (slashing damage) + 3d10 (lightning damage)",
  description: "Melee Weapon Attack: +15 to hit, reach 30 ft., one target. Hit: 13 (2d4 + 8) slashing damage plus 11 (2d10) lightning damage. If the target is a creature, it must succeed on a DC 24 Strength saving throw or be pulled up to 30 feet in a straight line toward Moloch.",
  based_on: null,
};

const hero = (attacks = homebrewWeapons([{ name: "Moloch's Whip", item_id: MOLOCH.id, attuned: false }], [MOLOCH], WEAPONS, "2024")): SheetCharacter => ({
  ability_scores: { STR: 12, DEX: 18 }, class_levels: [{ class: "Rogue", level: 5 }], proficiencies: {}, spells: {}, attacks,
});

describe("reading a homebrew weapon", () => {
  it("finds the dice and types in a damage line and in a stat block", () => {
    expect(damageParts("2d4 (slashing damage) + 3d10 (lightning damage)")).toEqual([{ dice: "2d4", type: "slashing" }, { dice: "3d10", type: "lightning" }]);
    expect(damageParts("Hit: 13 (2d4 + 8) slashing damage plus 11 (2d10) lightning damage")).toEqual([{ dice: "2d4", type: "slashing" }, { dice: "2d10", type: "lightning" }]);
    expect(damageParts("an extra 2d6 damage")).toEqual([{ dice: "2d6" }]);
  });

  it("finds the library weapon inside the name", () => {
    expect(findBaseWeapon(MOLOCH, WEAPONS)?.name).toBe("Whip");
    expect(findBaseWeapon({ name: "Frostbite", kind: "weapon", summary: "Weapon (Longsword), rare" }, WEAPONS)?.name).toBe("Longsword");
    expect(findBaseWeapon({ name: "Light Crossbow of Doom", kind: "weapon" }, WEAPONS)?.name).toBe("Crossbow, Light");
    expect(findBaseWeapon({ name: "Staff of Nothing", kind: "weapon" }, WEAPONS)).toBeNull();
  });

  it("Moloch's Whip: finesse whip, reach 30 ft, slashing + lightning, the pull on the card", () => {
    const [a] = homebrewWeapons([{ name: "Moloch's Whip", item_id: MOLOCH.id, attuned: false }], [MOLOCH], WEAPONS, "2024");
    expect(a).toMatchObject({
      name: "Moloch's Whip", kind: "weapon", damage: "2d4", damage_type: "slashing", ability: "finesse", ranged: false,
      range: "reach 30 ft", extra: [{ dice: "3d10", type: "lightning" }], magical: true, item: true,
    });
    expect(a.bonus).toBeUndefined(); // "+15 to hit" is Moloch's own number
    expect(a.note).toMatch(/DC 24 Strength save or be pulled up to 30 feet/);
    expect(reachOf(a)).toMatchObject({ melee: 30 });
  });

  it("rolls with the character's own numbers and changes when they change", () => {
    const c = hero();
    const o = allOptions(c, []).find((x) => x.name === "Moloch's Whip")!;
    expect(attackBonus(c, o)).toBe(4 + 3); // DEX +4, proficiency +3
    expect(damageExpression(c, o)).toBe("3d10+2d4+4");
    expect(damageText(c, o)).toBe("2d4+4 slashing + 3d10 lightning");
    const plan = planRoll(c, { kind: "damage", key: o.key });
    expect(plan.damageType).toBe("slashing + lightning");
    // DEX goes up, a level later: the whip follows
    const later = { ...c, ability_scores: { STR: 12, DEX: 20 }, class_levels: [{ class: "Rogue", level: 9 }] };
    expect(attackBonus(later, o)).toBe(5 + 4);
    expect(damageExpression(later, o)).toBe("3d10+2d4+5");
  });

  it("tells when the damage line and the description disagree", () => {
    const w = readItemWeapon(MOLOCH, WEAPONS[0], false)!;
    expect(w.notes.join(" ")).toMatch(/damage line says 2d4 slashing \+ 3d10 lightning but the description says 2d4 slashing \+ 2d10 lightning/);
    expect(itemWeaponLine(w)).toBe("works like a Whip · finesse · reach 30 ft · 2d4 + STR or DEX slashing + 3d10 lightning");
  });

  it("uses the description when there's no damage line, and a +N bonus", () => {
    const w = readItemWeapon({ name: "Flame Tongue Longsword +1", kind: "weapon", rarity: "Rare",
      description: "You gain a +1 bonus to attack and damage rolls made with this magic weapon. While it burns, it deals an extra 2d6 fire damage. If the target is undead, it takes another 1d8 radiant damage." }, WEAPONS[1], true)!;
    expect(w.attack).toMatchObject({ damage: "2d6", damage_type: "fire", bonus: 1 });
    // the base weapon's dice come first when the text only adds damage
    const plain = readItemWeapon({ name: "Sword of Sparks", kind: "weapon", description: "A longsword. It deals an extra 1d6 lightning damage on every hit." }, WEAPONS[1], true)!;
    expect(plain.attack).toMatchObject({ damage: "1d6", damage_type: "lightning" });
  });

  it("a library weapon with no dice in the text is just that weapon (with its +N)", () => {
    const w = readItemWeapon({ name: "Gultai's Shortsword +2", kind: "weapon", description: "An heirloom of the Gultai clan." }, WEAPONS[2], true)!;
    expect(w.attack).toMatchObject({ damage: "1d6", damage_type: "piercing", ability: "finesse", bonus: 2 });
  });

  it("ranged: DEX, and the range from the bow", () => {
    const w = readItemWeapon({ name: "Stormbow", kind: "weapon", summary: "Longbow, 1d8 piercing + 1d6 thunder" }, WEAPONS[3], true)!;
    expect(w.attack).toMatchObject({ ability: "DEX", ranged: true, range: "150/600 ft", damage: "1d8", extra: [{ dice: "1d6", type: "thunder" }] });
  });

  it("needs attunement: only the plain weapon until attuned", () => {
    const item = { ...MOLOCH, attunement: true };
    const off = homebrewWeapons([{ name: "Moloch's Whip", item_id: item.id, attuned: false }], [item], WEAPONS)[0];
    expect(off).toMatchObject({ damage: "1d4", damage_type: "slashing" });
    expect(off.extra).toBeUndefined();
    expect(off.magical).toBeUndefined();
    const on = homebrewWeapons([{ name: "Moloch's Whip", item_id: item.id, attuned: true }], [item], WEAPONS)[0];
    expect(on.extra).toEqual([{ dice: "3d10", type: "lightning" }]);
  });

  it("not a weapon: a ring or a potion gives no attack", () => {
    expect(readItemWeapon({ name: "Ring of Sparks", kind: "magic", description: "Once per day you can cast a spark for 1d6 lightning damage." }, null, true)).toBeNull();
    expect(readItemWeapon({ name: "Healing Draught", kind: "potion", summary: "2d4+2 healing" }, null, true)).toBeNull();
  });

  it("the DM's pick (based_on) wins over the name", () => {
    const item = { ...MOLOCH, name: "Moloch's Longsword", based_on: "2024:whip" };
    expect(homebrewWeapons([{ name: item.name, item_id: item.id, attuned: false }], [item], WEAPONS)[0].range).toBe("reach 30 ft");
  });

  it("equipped gear: library weapons and homebrew together; a sheet attack with the same name wins", () => {
    const g = {
      gear: [
        { name: "Morningstar", srd_id: "2024:morningstar", item_id: null, attuned: false },
        { name: "Moloch's Whip", srd_id: null, item_id: MOLOCH.id, attuned: false },
      ],
      lib: [{ id: "2024:morningstar", kind: "weapon", data: { damage: "1d8", type: "Piercing", props: [], range: { normal: 5 } } }],
      items: [MOLOCH], weapons: WEAPONS,
    };
    expect(gearAttacks(g, []).map((a) => a.name)).toEqual(["Morningstar", "Moloch's Whip"]);
    expect(gearAttacks(g, [{ name: "moloch's whip", kind: "weapon", damage: "1d4" }]).map((a) => a.name)).toEqual(["Morningstar"]);
    // unequipped (not in the list): no attack
    expect(gearAttacks({ ...g, gear: [] }, [])).toEqual([]);
  });

  it("\"Two-handed\" in the item's own text: held in two hands (Great Weapon Fighting), even on a whip", () => {
    const big = { ...MOLOCH, description: `Two-handed. ${MOLOCH.description}` };
    const [a] = homebrewWeapons([{ name: big.name, item_id: big.id, attuned: false }], [big], WEAPONS);
    expect(a.two_hands).toBe(true);
    expect(homebrewWeapons([{ name: MOLOCH.name, item_id: MOLOCH.id, attuned: false }], [MOLOCH], WEAPONS)[0].two_hands).toBeUndefined();
  });
});
