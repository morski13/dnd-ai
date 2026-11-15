// Wild Surge for every barbarian who has it, with nothing to set up: Path of Wild Magic (Tasha's) or
// Path of the Wild Soul (UA). The sheet loader adds it (never saved back), and fills in what a sheet's own
// Wild Surge table is missing (the lasting effects), so raging always rolls it.
import type { Attack, TableRow } from "../rules";
import { isWildMagic, wildMagicSurge, wildMagicTable } from "./wild-magic";
import { isWildSoul, wildSurgeTable } from "./wild-soul";

type Classes = { class: string; subclass?: string; level: number }[];
const names = (features: (string | { name: string })[]) => features.map((f) => (typeof f === "string" ? f : f?.name ?? "").toLowerCase());

/** Which Wild Surge table this character uses, or null (not a barbarian with Wild Surge). */
export function wildSurgeKind(classes: Classes, features: (string | { name: string })[]): "magic" | "soul" | null {
  const barb = classes.find((c) => /^barbarian$/i.test(c.class));
  if (!barb || barb.level < 3) return null;
  const f = names(features);
  if (isWildSoul(barb.subclass)) return "soul";
  if (isWildMagic(barb.subclass)) return "magic";
  if (!f.some((n) => n.startsWith("wild surge"))) return null;
  // only the feature on the sheet: the subclass's other features tell which one it is
  return f.some((n) => /magic reserves|lingering magic|arcane rebuke|chaotic fury/.test(n)) ? "soul" : "magic";
}

const tableOf = (kind: "magic" | "soul"): TableRow[] => (kind === "soul" ? wildSurgeTable() : wildMagicTable());

/**
 * The attacks to show for Wild Surge: the sheet's own, completed (rolls when you rage, lasting effects),
 * or a new one. Returns the full attack list.
 */
export function withWildSurge(attacks: Attack[], classes: Classes, features: (string | { name: string })[], hasRage: boolean): Attack[] {
  const kind = wildSurgeKind(classes, features);
  if (!kind) return attacks;
  const builtIn = tableOf(kind);
  const fill = (a: Attack): Attack => {
    if (a.kind !== "table" || !/^(wild surge|chaotic fury)$/i.test(a.name)) return a;
    const table = (a.table?.length ? a.table : builtIn).map((r) => {
      const same = builtIn.find((b) => b.name.toLowerCase() === r.name.toLowerCase() || (b.min === r.min && b.max === r.max && !a.table?.length));
      return r.lasting === undefined && same?.lasting ? { ...r, lasting: same.lasting } : r;
    });
    return { ...a, table, ...(/^wild surge$/i.test(a.name) && !a.trigger_on && hasRage ? { trigger_on: "Rage" } : {}) };
  };
  const out = attacks.map(fill);
  if (!out.some((a) => /^wild surge$/i.test(a.name))) {
    out.push(kind === "magic" ? wildMagicSurge() : {
      name: "Wild Surge", kind: "table", action: "free", damage: "1d8", trigger_on: "Rage", dc_ability: "CON", table: builtIn,
      note: "Rolled by itself when you start raging. Saves use DC 8 + proficiency + CON. Lasting effects end with the rage.",
    });
  }
  return out;
}
