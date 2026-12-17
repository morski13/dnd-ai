import { describe, expect, it } from "vitest";
import { fitMessages, shrinkPlan, tooLarge } from "./fit";

const GROQ = '{"error":{"message":"Request too large for model `openai/gpt-oss-120b` in organization `org_x` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Requested 10542, please reduce your message size and try again."}}';

describe("fitting a request into a small AI", () => {
  it("reads Groq's 413", () => {
    expect(tooLarge(413, GROQ)).toEqual({ limit: 8000, requested: 10542 });
    expect(tooLarge(429, "Rate limit reached, try again in 5s")).toBeNull();
    expect(tooLarge(500, GROQ)).toBeNull();
  });
  it("plans an answer size and how much text to keep", () => {
    const p = shrinkPlan(8000, 10542, 1500)!;
    expect(p.maxTokens).toBe(1500);
    expect(p.ratio).toBeGreaterThan(0.6);
    expect(p.ratio).toBeLessThan(0.65);
    expect(shrinkPlan(1000, 9000, 1500)).toBeNull();
  });
  it("cuts the longest message from the middle and keeps the question at the end", () => {
    const long = "START " + "x".repeat(9000) + " QUESTION?";
    const out = fitMessages([{ role: "system", content: "Be brief." }, { role: "user", content: long }], 0.5);
    expect(out[0].content).toBe("Be brief.");
    expect(out[1].content.startsWith("START")).toBe(true);
    expect(out[1].content.endsWith("QUESTION?")).toBe(true);
    expect(out[1].content.length).toBeLessThan(4700);
  });
});
