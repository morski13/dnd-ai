// Path of Wild Magic (Barbarian subclass, Tasha's Cauldron of Everything): the Wild Surge table, in our own words.
// Rolled by itself when the barbarian starts raging (trigger_on "Rage"). Saves: DC 8 + proficiency + CON.
import type { Attack, TableRow } from "../rules";

export const isWildMagic = (subclass?: string) => /wild\s*magic/i.test(subclass ?? "");

export function wildMagicTable(): TableRow[] {
  return [
    { min: 1, max: 1, name: "Shadow tendrils", text: "Each creature you choose within 30 ft makes a CON save or takes 1d12 necrotic damage. You gain 1d12 temporary HP (the app uses the same d12).",
      effect: { kind: "save", damage: "1d12", damage_type: "necrotic", save_ability: "CON", half_on_save: false, many: true, then: { temp_hp: "rolled" } } },
    { min: 2, max: 2, name: "Teleport", text: "Teleport up to 30 ft to a free space you can see. Until the rage ends you can do it again as a bonus action on each of your turns.",
      lasting: { note: "Bonus action: teleport up to 30 ft" } },
    { min: 3, max: 3, name: "Exploding spirit", text: "A spirit appears within 5 ft of a creature you choose within 30 ft and bursts at the end of the turn: each creature within 5 ft of it makes a DEX save or takes 1d6 force damage. Until the rage ends you can call another as a bonus action.",
      effect: { kind: "save", damage: "1d6", damage_type: "force", save_ability: "DEX", half_on_save: false, many: true },
      lasting: { note: "Bonus action: another exploding spirit (DEX save or 1d6 force)" } },
    { min: 4, max: 4, name: "Magic weapon", text: "Until the rage ends, the weapon you hold deals force damage, gains light and thrown (20/60 ft), and flies back to your hand at the end of your turn.",
      lasting: { note: "Your weapon deals force damage, is light and thrown (20/60 ft), and comes back to your hand" } },
    { min: 5, max: 5, name: "Retribution", text: "Until the rage ends, a creature that hits you with an attack roll takes 1d6 force damage.",
      lasting: { note: "A creature that hits you with an attack takes 1d6 force damage" } },
    { min: 6, max: 6, name: "Protective lights", text: "Until the rage ends, you and each creature you choose within 10 ft of you get +1 AC.",
      lasting: { ac: 1, note: "+1 AC for you and creatures you choose within 10 ft" } },
    { min: 7, max: 7, name: "Flowers and vines", text: "Until the rage ends, the ground within 15 ft of you is difficult terrain for your enemies.",
      lasting: { note: "Ground within 15 ft of you is difficult terrain for your enemies" } },
    { min: 8, max: 8, name: "Bolt of light", text: "A creature you choose within 30 ft makes a CON save or takes 1d6 radiant damage and is blinded until the start of your next turn. Until the rage ends you can do it again as a bonus action on each of your turns.",
      effect: { kind: "save", damage: "1d6", damage_type: "radiant", save_ability: "CON", half_on_save: false },
      lasting: { note: "Bonus action: another bolt of light (CON save or 1d6 radiant, blinded)" } },
  ];
}

/** The Wild Surge action for a Wild Magic barbarian (added by the sheet loader; never saved back). */
export function wildMagicSurge(): Attack {
  return {
    name: "Wild Surge", kind: "table", action: "free", damage: "1d8", trigger_on: "Rage", dc_ability: "CON", table: wildMagicTable(),
    note: "Rolled by itself when you start raging. Saves use DC 8 + proficiency + CON. Lasting effects end with the rage.",
  };
}
