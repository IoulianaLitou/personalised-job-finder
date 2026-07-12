import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardNotFoundError } from "../../src/sources/types.js";
import { fetchJobsForBoard } from "../../src/sources/greenhouse.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("greenhouse fetchJobsForBoard", () => {
  it("maps a raw job into the shared Job shape, including a salary scan of the description", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        jobs: [
          {
            id: 12345,
            title: "Account Executive",
            absolute_url: "https://job-boards.greenhouse.io/acme/jobs/12345",
            updated_at: "2026-07-01T00:00:00-04:00",
            first_published: "2026-06-20T00:00:00-04:00",
            location: { name: "San Francisco, CA" },
            content: "<p>Great role. Salary range: $150,000 - $180,000.</p>",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const jobs = await fetchJobsForBoard("acme");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true",
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      id: "12345",
      title: "Account Executive",
      absolute_url: "https://job-boards.greenhouse.io/acme/jobs/12345",
      location: { name: "San Francisco, CA" },
      salary: "$150,000 – $180,000",
      source: "greenhouse",
    });
  });

  it("throws BoardNotFoundError on a 404", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(404, {})));
    await expect(fetchJobsForBoard("does-not-exist")).rejects.toBeInstanceOf(BoardNotFoundError);
  });

  it("throws a plain Error on other non-OK statuses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(500, {})));
    await expect(fetchJobsForBoard("acme")).rejects.toThrow(/500/);
  });

  it("returns an empty array when the board has no jobs", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(200, { jobs: [] })));
    expect(await fetchJobsForBoard("acme")).toEqual([]);
  });
});
