import { describe, expect, it } from "vitest";
import { PRESET_COMPANIES } from "../../src/sources/companies.js";

const VALID_SOURCES = new Set(["greenhouse", "ashby", "lever", "recruitee", "arbeitnow"]);

describe("PRESET_COMPANIES", () => {
  it("is non-empty", () => {
    expect(PRESET_COMPANIES.length).toBeGreaterThan(0);
  });

  it("has no duplicate tokens", () => {
    const tokens = PRESET_COMPANIES.map((c) => c.token);
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it("has no duplicate labels", () => {
    const labels = PRESET_COMPANIES.map((c) => c.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("every entry has a non-empty label, token, and a valid source", () => {
    for (const company of PRESET_COMPANIES) {
      expect(company.label.length).toBeGreaterThan(0);
      expect(company.token.length).toBeGreaterThan(0);
      expect(VALID_SOURCES.has(company.source)).toBe(true);
    }
  });

  it("is sorted alphabetically by label", () => {
    const labels = PRESET_COMPANIES.map((c) => c.label);
    const sorted = [...labels].sort((a, b) => a.localeCompare(b));
    expect(labels).toEqual(sorted);
  });
});
