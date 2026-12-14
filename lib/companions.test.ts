import { describe, expect, it } from "vitest";
import { attackLine, cleanCompanions, companionFrom } from "./companions";

describe("companions", () => {
  it("makes a companion from a library creature", () => {
    const wolf = companionFrom({ name: "Wolf", ac: 12, hp: 11, speed: "40 ft.",
      actions: [{ name: "Bite", kind: "attack", bonus: 4, damage: "1d6+2", damage_type: "piercing" }, { name: "Multiattack", kind: "multiattack" }] }, "Beast companion", "Sivko");
    expect(wolf).toMatchObject({ name: "Sivko", kind: "Beast companion", from: "Wolf", ac: 12, hp: 11, hpMax: 11, speed: "40 ft." });
    expect(wolf.attacks).toEqual([{ name: "Bite", kind: "attack", bonus: 4, damage: "1d6+2", damage_type: "piercing" }]);
    expect(attackLine(wolf.attacks[0])).toBe("Bite +4 · 1d6+2 piercing");
  });
  it("keeps save attacks and drops the recharge note from the name", () => {
    const c = companionFrom({ name: "Imp", ac: 13, hp: 21, actions: [{ name: "Breath (Recharge 5-6)", kind: "save", dc: 13, save_ability: "DEX", damage: "4d6", damage_type: "fire" }] });
    expect(c.attacks[0]).toEqual({ name: "Breath", kind: "save", dc: 13, ability: "DEX", damage: "4d6", damage_type: "fire" });
    expect(attackLine(c.attacks[0])).toBe("Breath DC 13 DEX · 4d6 fire");
  });
  it("cleans what's sent: limits, HP in range, bad dice dropped, unknown kind → Pet", () => {
    const out = cleanCompanions([
      { name: "Owl", kind: "Familiar", ac: 11, hp: 99, hpMax: 1, attacks: [{ name: "Talons", bonus: 3, damage: "1" }, { name: "Bad", damage: "lots" }] },
      { name: "" }, null, { name: "Mule", kind: "Truck" },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ name: "Owl", kind: "Familiar", hp: 1, hpMax: 1 });
    expect(out[0].attacks.map((a) => a.name)).toEqual(["Talons"]);
    expect(out[1]).toMatchObject({ name: "Mule", kind: "Pet", hp: 10, hpMax: 10, attacks: [] });
    expect(cleanCompanions("nope")).toEqual([]);
  });
});
