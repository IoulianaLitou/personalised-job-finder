import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SAMPLE_JOB = {
  slug: "frontend-engineer-berlin-123",
  company_name: "Acme GmbH",
  title: "Frontend Engineer",
  description: "Build things.",
  url: "https://www.arbeitnow.com/jobs/companies/acme/frontend-engineer-berlin-123",
  location: "Berlin",
  created_at: 1783774824,
};

// The module keeps an in-memory feed cache across calls (by design, to avoid
// hammering the aggregator), which would leak between tests — re-import the
// module fresh each time so every test starts with an empty cache.
beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("arbeitnow fetchJobsForBoard", () => {
  it("scans the paginated feed and keeps only postings matching the company name", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      const page = new URL(url).searchParams.get("page");
      if (page === "1") {
        return Promise.resolve(
          jsonResponse(200, { data: [SAMPLE_JOB, { ...SAMPLE_JOB, company_name: "Other Co" }] }),
        );
      }
      return Promise.resolve(jsonResponse(200, { data: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { fetchJobsForBoard } = await import("../../src/sources/arbeitnow.js");
    const jobs = await fetchJobsForBoard("Acme GmbH");

    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      id: "frontend-engineer-berlin-123",
      title: "Frontend Engineer",
      absolute_url: SAMPLE_JOB.url,
      location: { name: "Berlin" },
      source: "arbeitnow",
    });
    // Matching is case-insensitive.
    expect(await (await import("../../src/sources/arbeitnow.js")).fetchJobsForBoard("acme gmbh")).toHaveLength(1);
  });

  it("throws BoardNotFoundError when no posting matches the company name", async () => {
    // A fresh Response per call — reusing one Response instance across the
    // fetcher's multiple pagination calls would fail (a body can only be
    // read once).
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(200, { data: [SAMPLE_JOB] }))),
    );

    // BoardNotFoundError must come from the same fresh module registry as
    // the re-imported fetcher — vi.resetModules() gives each import() its
    // own realm, so a class imported before the reset would fail
    // `instanceof` even though it's "the same" class by name.
    const { fetchJobsForBoard } = await import("../../src/sources/arbeitnow.js");
    const { BoardNotFoundError } = await import("../../src/sources/types.js");
    await expect(fetchJobsForBoard("Nonexistent Co")).rejects.toBeInstanceOf(BoardNotFoundError);
  });

  it("caches the feed across calls within the TTL instead of re-fetching", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      const page = new URL(url).searchParams.get("page");
      if (page === "1") return Promise.resolve(jsonResponse(200, { data: [SAMPLE_JOB] }));
      return Promise.resolve(jsonResponse(200, { data: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { fetchJobsForBoard } = await import("../../src/sources/arbeitnow.js");
    await fetchJobsForBoard("Acme GmbH");
    const callsAfterFirst = fetchMock.mock.calls.length;
    await fetchJobsForBoard("Acme GmbH");

    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });
});
