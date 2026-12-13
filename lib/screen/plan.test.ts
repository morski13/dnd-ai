import { describe, expect, it } from "vitest";
import type { DocNode } from "../vault/doc";
import { cleanTrackers, planOrder, readPlan } from "./plan";

const t = (s: string): DocNode => ({ type: "text", text: s });
const p = (...s: (string | DocNode)[]): DocNode => ({ type: "paragraph", content: s.map((x) => (typeof x === "string" ? t(x) : x)) });
const h = (level: number, s: string): DocNode => ({ type: "heading", attrs: { level }, content: [t(s)] });
const ul = (...items: string[]): DocNode => ({ type: "bulletList", content: items.map((i) => ({ type: "listItem", content: [p(i)] })) });

describe("readPlan", () => {
  const doc: DocNode = { type: "doc", content: [
    h(1, "Prva noć"),
    p("Mora dolazi u gostinjsku kuću."),
    h(2, "Straža"),
    p({ type: "text", text: "Pročitajte:", marks: [{ type: "bold" }] }, t(" Kiša je stala. Nešto sitno izlazi iz ključaonice.")),
    p("Perception DC 15 (DC 10 ako gori sveća)."),
    ul("Napadne moru: jedan pogodak je tera", "Uhvati leptira: Sleight of Hand DC 15"),
    h(3, "Ostatak noći"),
    { type: "secret", content: [p("Read aloud (if someone is with Milica): Her breathing slows.")] },
    h(2, "Jutro"),
    p("Read aloud: The roosters crow."),
  ] };
  const r = readPlan(doc);

  it("splits at level-2 headings and keeps the text before them", () => {
    expect(r.intro).toEqual(["Mora dolazi u gostinjsku kuću."]);
    expect(r.parts.map((x) => x.heading)).toEqual(["Straža", "Jutro"]);
  });
  it("finds the read-aloud text in Serbian and English, also inside DM-only blocks", () => {
    expect(r.parts[0].readAloud).toEqual(["Kiša je stala. Nešto sitno izlazi iz ključaonice.", "Her breathing slows."]);
    expect(r.parts[1].readAloud).toEqual(["The roosters crow."]);
  });
  it("puts anything with a DC under checks, the rest under notes", () => {
    expect(r.parts[0].checks).toEqual(["Perception DC 15 (DC 10 ako gori sveća).", "Uhvati leptira: Sleight of Hand DC 15"]);
    expect(r.parts[0].notes).toEqual(["Napadne moru: jedan pogodak je tera", "OSTATAK NOĆI"]);
  });
  it("copes with an empty document", () => expect(readPlan(null)).toEqual({ intro: [], parts: [] }));
});

describe("trackers", () => {
  it("cleans what's stored", () => {
    expect(cleanTrackers([{ id: "s", name: " Strah sela ", value: 14, max: 10 }, { name: "" }, "x", { name: "Doom", value: -2 }])).toEqual([
      { id: "s", name: "Strah sela", value: 10, max: 10 }, { id: "t3", name: "Doom", value: 0, max: 10 },
    ]);
    expect(cleanTrackers(null)).toEqual([]);
  });
});

describe("planOrder", () => {
  it("puts numbered plans in story order, then the rest", () => {
    const titles = ["Extra", "10 · End", "2 · Night", "Session 1: Arrival", "0 · Overview"].map((title, sort) => ({ title, sort }));
    expect(planOrder(titles).map((x) => x.title)).toEqual(["0 · Overview", "Session 1: Arrival", "2 · Night", "10 · End", "Extra"]);
  });
});
