import { describe, expect, it } from "vitest";
import {
  composePrompt,
  splitPrompt,
  judgingParameters,
} from "@/shared/prompt-editor";

const text =
  "QA: Assess the transcript with evidence. Return the required JSON schema.";
const parameters = [
  { name: "Budget", description: "Confirmed buying budget", weight: 60 },
  { name: "Urgency", description: "Requested deployment date", weight: 40 },
];
describe("versioned judging parameters", () => {
  it("preserves legacy free-form prompts without inventing parameters", () => {
    expect(splitPrompt(text)).toEqual({ text, parameters: [] });
    expect(composePrompt(text, [])).toBe(text);
  });
  it("round-trips weighted criteria inside the exact prompt sent to analysis", () => {
    const compiled = composePrompt(text, parameters);
    expect(compiled).toContain('"weight": 60');
    expect(compiled).toContain("Confirmed buying budget");
    expect(compiled).toContain("override earlier weights");
    expect(splitPrompt(compiled)).toEqual({ text, parameters });
  });
  it("rejects invalid totals, names and out-of-range weights", () => {
    expect(
      judgingParameters.safeParse([{ ...parameters[0], weight: 50 }]).success,
    ).toBe(false);
    expect(
      judgingParameters.safeParse([{ ...parameters[0], name: "", weight: 100 }])
        .success,
    ).toBe(false);
    expect(
      judgingParameters.safeParse([{ ...parameters[0], weight: 101 }]).success,
    ).toBe(false);
    expect(
      judgingParameters.safeParse([
        { ...parameters[0], weight: -1 },
        { ...parameters[1], weight: 101 },
      ]).success,
    ).toBe(false);
  });
  it("keeps malformed metadata intact instead of silently deleting prompt content", () => {
    const malformed = composePrompt(text, parameters).slice(0, -1);
    expect(splitPrompt(malformed)).toEqual({ text: malformed, parameters: [] });
  });
  it("supports removing all structured parameters without changing the base instructions", () => {
    const decoded = splitPrompt(composePrompt(text, parameters));
    expect(composePrompt(decoded.text, [])).toBe(text);
  });
});
