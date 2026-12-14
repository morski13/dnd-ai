import { describe, expect, it } from "vitest";
import { joinPieces, newNames, notesDoc, notesPrompt, parseNotes } from "./session-notes";
import { docText, stripSecrets } from "./vault/doc";

describe("session notes", () => {
  it("reads the AI's JSON, even wrapped in words, and drops junk", () => {
    const n = parseNotes('Here you go:\n{"summary":"The party reached Gluvo.","happened":["Met the priest"],"people":[{"name":"Pop Mile","note":"the priest"},"Stana",{"note":"no name"}],"loot":[3,"20 gp"]}');
    expect(n?.summary).toBe("The party reached Gluvo.");
    expect(n?.people).toEqual([{ name: "Pop Mile", note: "the priest" }, { name: "Stana", note: "" }]);
    expect(n?.loot).toEqual(["20 gp"]);
    expect(n?.places).toEqual([]);
    expect(parseNotes("no json here")).toBeNull();
    expect(parseNotes('{"summary":""}')).toBeNull();
  });

  it("joins recorded pieces without silence ghosts and repeats", () => {
    expect(joinPieces(["  We open the  door. ", "Thank you.", "We open the door.", "", "A wolf!"])).toBe("We open the door.\n\nA wolf!");
  });

  it("puts the transcript in a DM-only block", () => {
    const d = notesDoc("Session 2 notes", parseNotes('{"summary":"S","happened":["A"],"quotes":["\\"Run!\\""]}'), "secret talk\n\nmore", true);
    expect(docText(d)).toContain("secret talk");
    expect(docText(d)).toContain("“Run!”");
    expect(docText(stripSecrets(d))).not.toContain("secret talk");
    // no AI: the transcript is the page
    expect(docText(notesDoc("N", null, "just this", true))).toContain("just this");
  });

  it("offers pages only for new names", () => {
    const n = parseNotes('{"summary":"S","people":[{"name":"Stana"},{"name":"Pop Mile"}],"places":[{"name":"Gluvo"}]}')!;
    expect(newNames(n, ["pop mile"]).map((x) => `${x.kind}:${x.name}`)).toEqual(["npcs:Stana", "places:Gluvo"]);
  });

  it("gives the AI the names it should spell right", () => {
    const { user } = notesPrompt("hello", { campaign: "Gluvo doba", session: "Session 1", party: ["Marko"], known: ["Stana"] });
    expect(user).toContain("Marko");
    expect(user).toContain("Stana");
  });
});
