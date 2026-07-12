import { describe, expect, it } from "vitest";
import {
  dateCutoff,
  matchesLocation,
  matchesTitle,
  slugifyCompanyName,
} from "../src/search-filters.js";

describe("dateCutoff", () => {
  it("returns a date N days in the past for preset options", () => {
    const cutoff = dateCutoff("7d");
    const expected = Date.now() - 7 * 24 * 60 * 60 * 1000;
    expect(cutoff.getTime()).toBeCloseTo(expected, -3);
  });

  it("uses customDays for the 'other' option", () => {
    const cutoff = dateCutoff("other", 45);
    const expected = Date.now() - 45 * 24 * 60 * 60 * 1000;
    expect(cutoff.getTime()).toBeCloseTo(expected, -3);
  });

  it("defaults to 1 day when 'other' has no customDays", () => {
    const cutoff = dateCutoff("other");
    const expected = Date.now() - 1 * 24 * 60 * 60 * 1000;
    expect(cutoff.getTime()).toBeCloseTo(expected, -3);
  });
});

describe("matchesLocation", () => {
  it("matches San Francisco substrings for the san_francisco option", () => {
    expect(matchesLocation("San Francisco, CA", "san_francisco")).toBe(true);
    expect(matchesLocation("Oakland, CA", "san_francisco")).toBe(false);
  });

  it("matches any Bay Area city for the bay_area option", () => {
    expect(matchesLocation("Oakland, CA", "bay_area")).toBe(true);
    expect(matchesLocation("Mountain View, CA", "bay_area")).toBe(true);
    expect(matchesLocation("Costa Mesa, CA", "bay_area")).toBe(false);
  });

  it("matches a case-insensitive custom substring for the other option", () => {
    expect(matchesLocation("Costa Mesa, California", "other", "costa mesa")).toBe(true);
    expect(matchesLocation("Dublin, Ireland", "other", "costa mesa")).toBe(false);
  });

  it("requires a non-empty customLocation for the other option", () => {
    expect(matchesLocation("Anywhere", "other", "")).toBe(false);
    expect(matchesLocation("Anywhere", "other", undefined)).toBe(false);
  });
});

describe("matchesTitle", () => {
  it("matches an exact phrase regardless of case", () => {
    expect(matchesTitle("Senior Backend Engineer", "senior backend engineer")).toBe(true);
  });

  it("matches via word overlap after stripping seniority stopwords", () => {
    expect(matchesTitle("Staff Software Engineer, Banking", "Senior Software Engineer")).toBe(true);
    expect(matchesTitle("Backend Engineer II", "Senior Backend Engineer")).toBe(true);
    expect(matchesTitle("Tech Lead, Payments", "Lead")).toBe(true);
  });

  it("does not match unrelated titles", () => {
    expect(matchesTitle("Product Designer", "Backend Engineer")).toBe(false);
  });

  it("treats an empty target title as matching everything", () => {
    expect(matchesTitle("Software Engineer", "")).toBe(true);
  });

  // Regression tests: an earlier version used raw substring matching, which
  // wrongly matched "account" inside "Accounting" and "lead" inside
  // "Leadership" — whole-word matching fixes both.
  it("does not treat a word as a substring match of a longer word", () => {
    expect(matchesTitle("Accounting Channel Partner Manager", "Account Executive")).toBe(false);
    expect(matchesTitle("Leadership Development Program", "Lead")).toBe(false);
  });

  it("still matches the whole word when it legitimately appears", () => {
    expect(matchesTitle("Senior Account Executive", "Account Executive")).toBe(true);
  });
});

describe("slugifyCompanyName", () => {
  it("lowercases and strips non-alphanumeric characters", () => {
    expect(slugifyCompanyName("Acme Corp.")).toBe("acmecorp");
    expect(slugifyCompanyName("Anduril Industries")).toBe("andurilindustries");
    expect(slugifyCompanyName("Ramp")).toBe("ramp");
  });
});
