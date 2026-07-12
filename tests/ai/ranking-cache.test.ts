import { describe, expect, it } from "vitest";
import { getCachedRanking, hashCvText, setCachedRanking } from "../../src/ai/ranking-cache.js";
import type { RankingItem } from "../../src/ai/ranking.js";

function sampleRanking(overrides: Partial<RankingItem> = {}): RankingItem {
  return {
    jobUrl: "https://example.com/jobs/1",
    atsScore: 85,
    titleRelevance: 90,
    matchedSkills: ["TypeScript"],
    missingSkills: [],
    ...overrides,
  };
}

describe("hashCvText", () => {
  it("returns a stable hash for the same text", () => {
    expect(hashCvText("some resume text")).toBe(hashCvText("some resume text"));
  });

  it("returns different hashes for different text", () => {
    expect(hashCvText("resume A")).not.toBe(hashCvText("resume B"));
  });

  it("returns a sentinel value when there is no CV", () => {
    expect(hashCvText(undefined)).toBe("no-cv");
  });
});

describe("ranking cache get/set", () => {
  it("returns undefined for a key that was never set", () => {
    expect(getCachedRanking("session-1", "https://example.com/jobs/999", "hash", "")).toBeUndefined();
  });

  it("round-trips a ranking under the same session/url/cv/title key", () => {
    const sessionId = `session-${Math.random()}`;
    const ranking = sampleRanking({ jobUrl: "https://example.com/jobs/round-trip" });

    setCachedRanking(sessionId, "cv-hash", "target title", ranking);

    expect(getCachedRanking(sessionId, ranking.jobUrl, "cv-hash", "target title")).toEqual(ranking);
  });

  it("misses when the CV hash differs (a different resume was uploaded)", () => {
    const sessionId = `session-${Math.random()}`;
    const ranking = sampleRanking({ jobUrl: "https://example.com/jobs/cv-hash-miss" });

    setCachedRanking(sessionId, "cv-hash-a", "", ranking);

    expect(getCachedRanking(sessionId, ranking.jobUrl, "cv-hash-b", "")).toBeUndefined();
  });

  it("misses when the target title differs", () => {
    const sessionId = `session-${Math.random()}`;
    const ranking = sampleRanking({ jobUrl: "https://example.com/jobs/title-miss" });

    setCachedRanking(sessionId, "cv-hash", "engineer", ranking);

    expect(getCachedRanking(sessionId, ranking.jobUrl, "cv-hash", "designer")).toBeUndefined();
  });

  it("keys on the job URL rather than any per-platform id", () => {
    const sessionId = `session-${Math.random()}`;
    const ranking = sampleRanking({ jobUrl: "https://boards.greenhouse.io/acme/jobs/123" });

    setCachedRanking(sessionId, "cv-hash", "", ranking);

    expect(
      getCachedRanking(sessionId, "https://boards.greenhouse.io/acme/jobs/123", "cv-hash", ""),
    ).toEqual(ranking);
    expect(
      getCachedRanking(sessionId, "https://jobs.lever.co/acme/123", "cv-hash", ""),
    ).toBeUndefined();
  });
});
