import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardNotFoundError } from "../../src/sources/types.js";
import { fetchJobsForBoard } from "../../src/sources/ashby.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ashby fetchJobsForBoard", () => {
  it("maps a raw job, preferring the structured compensation summary for salary", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        jobs: [
          {
            id: "abc-123",
            title: "Senior Software Engineer",
            jobUrl: "https://jobs.ashbyhq.com/acme/abc-123",
            publishedAt: "2026-07-01T00:00:00.000Z",
            location: "Remote (US)",
            isListed: true,
            descriptionHtml: "<p>Job description</p>",
            shouldDisplayCompensationOnJobPostings: true,
            compensation: {
              scrapeableCompensationSalarySummary: "$200K - $300K",
              compensationTierSummary: "$200K – $300K • Offers Equity",
            },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const jobs = await fetchJobsForBoard("acme");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.ashbyhq.com/posting-api/job-board/acme?includeCompensation=true",
    );
    expect(jobs[0]).toMatchObject({
      id: "abc-123",
      title: "Senior Software Engineer",
      absolute_url: "https://jobs.ashbyhq.com/acme/abc-123",
      location: { name: "Remote (US)" },
      salary: "$200K - $300K",
      source: "ashby",
    });
  });

  it("omits salary when the company opted out of compensation disclosure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          jobs: [
            {
              id: "abc-123",
              title: "Engineer",
              jobUrl: "https://jobs.ashbyhq.com/acme/abc-123",
              publishedAt: "2026-07-01T00:00:00.000Z",
              location: "Remote",
              shouldDisplayCompensationOnJobPostings: false,
              compensation: { scrapeableCompensationSalarySummary: "$200K - $300K" },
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
