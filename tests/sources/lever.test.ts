import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardNotFoundError } from "../../src/sources/types.js";
import { fetchJobsForBoard } from "../../src/sources/lever.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("lever fetchJobsForBoard", () => {
  it("maps a raw posting into the shared Job shape", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, [
        {
          id: "job-1",
          text: "Forward Deployed Engineer",
          createdAt: 1778622524938,
          hostedUrl: "https://jobs.lever.co/acme/job-1",
          categories: { location: "Palo Alto, CA" },
          description: "<p>Base salary: $180,000 - $220,000</p>",
        },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);

    const jobs = await fetchJobsForBoard("acme");

    expect(fetchMock).toHaveBeenCalledWith("https://api.lever.co/v0/postings/acme?mode=json");
    expect(jobs[0]).toMatchObject({
      id: "job-1",
      title: "Forward Deployed Engineer",
      absolute_url: "https://jobs.lever.co/acme/job-1",
      location: { name: "Palo Alto, CA" },
      salary: "$180,000 – $220,000",
      source: "lever",
    });
  });

  it("throws BoardNotFoundError on a 404", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(404, {})));
    await expect(fetchJobsForBoard("does-not-exist")).rejects.toBeInstanceOf(BoardNotFoundError);
  });
});
