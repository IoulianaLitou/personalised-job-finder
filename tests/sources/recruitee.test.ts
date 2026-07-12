import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardNotFoundError } from "../../src/sources/types.js";
import { fetchJobsForBoard } from "../../src/sources/recruitee.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recruitee fetchJobsForBoard", () => {
  it("maps a raw offer, formatting its structured salary field", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        offers: [
          {
            id: 42,
            title: "Frontend Engineer",
            careers_url: "https://careers.acme.com/o/frontend-engineer",
            location: "Amsterdam, Netherlands",
            created_at: "2026-07-01 00:00:00 UTC",
            published_at: "2026-07-02 00:00:00 UTC",
            description: "Build things.",
            requirements: "React experience.",
            salary: { min: 3900, max: 5400, period: "month", currency: "EUR" },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const jobs = await fetchJobsForBoard("acme");

    expect(fetchMock).toHaveBeenCalledWith("https://acme.recruitee.com/api/offers/");
    expect(jobs[0]).toMatchObject({
      id: "42",
      title: "Frontend Engineer",
      absolute_url: "https://careers.acme.com/o/frontend-engineer",
      location: { name: "Amsterdam, Netherlands" },
      salary: "EUR 3,900 – EUR 5,400/month",
      source: "recruitee",
    });
  });

  it("omits salary when min/max are not set", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          offers: [
            {
              id: 1,
              title: "Open Application",
              careers_url: "https://careers.acme.com/o/open",
              created_at: "2026-07-01 00:00:00 UTC",
              salary: { min: null, max: null, period: null, currency: null },
            },
          ],
        }),
      ),
    );

    const jobs = await fetchJobsForBoard("acme");
    expect(jobs[0].salary).toBeUndefined();
  });

  it("throws BoardNotFoundError on a 404", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(404, {})));
    await expect(fetchJobsForBoard("does-not-exist")).rejects.toBeInstanceOf(BoardNotFoundError);
  });
});
