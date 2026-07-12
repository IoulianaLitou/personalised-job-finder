import { beforeEach, describe, expect, it, vi } from "vitest";
import { BoardNotFoundError, type Job } from "../../src/sources/types.js";

vi.mock("../../src/sources/greenhouse.js", () => ({ fetchJobsForBoard: vi.fn() }));
vi.mock("../../src/sources/ashby.js", () => ({ fetchJobsForBoard: vi.fn() }));
vi.mock("../../src/sources/lever.js", () => ({ fetchJobsForBoard: vi.fn() }));
vi.mock("../../src/sources/recruitee.js", () => ({ fetchJobsForBoard: vi.fn() }));
vi.mock("../../src/sources/arbeitnow.js", () => ({ fetchJobsForBoard: vi.fn() }));

const { fetchJobsForBoard: mockGreenhouse } = await import("../../src/sources/greenhouse.js");
const { fetchJobsForBoard: mockAshby } = await import("../../src/sources/ashby.js");
const { fetchJobsForBoard: mockLever } = await import("../../src/sources/lever.js");
const { fetchJobsForBoard: mockRecruitee } = await import("../../src/sources/recruitee.js");
const { fetchJobsForBoard: mockArbeitnow } = await import("../../src/sources/arbeitnow.js");
const { fetchJobsForCompany } = await import("../../src/sources/registry.js");

const SAMPLE_JOBS: Job[] = [
  {
    id: "1",
    title: "Engineer",
    absolute_url: "https://example.com/1",
    updated_at: "2026-01-01T00:00:00Z",
    location: { name: "Remote" },
    source: "greenhouse",
  },
];

describe("fetchJobsForCompany", () => {
  // Resets call history (but not queued *Once return values, which each
  // test sets up fresh anyway) so "not.toHaveBeenCalled()" assertions in
  // later tests aren't tripped up by calls recorded during earlier tests.
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls only the matching fetcher when the source is known", async () => {
    vi.mocked(mockGreenhouse).mockResolvedValueOnce(SAMPLE_JOBS);

    const jobs = await fetchJobsForCompany("Acme", "acme", "greenhouse");

    expect(jobs).toBe(SAMPLE_JOBS);
    expect(mockGreenhouse).toHaveBeenCalledWith("acme");
    expect(mockAshby).not.toHaveBeenCalled();
  });

  it("tries each platform in order for an unknown source, stopping at the first hit", async () => {
    vi.mocked(mockGreenhouse).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockAshby).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockLever).mockResolvedValueOnce(SAMPLE_JOBS);

    const jobs = await fetchJobsForCompany("Acme", "acme", undefined);

    expect(jobs).toBe(SAMPLE_JOBS);
    expect(mockGreenhouse).toHaveBeenCalled();
    expect(mockAshby).toHaveBeenCalled();
    expect(mockLever).toHaveBeenCalled();
    expect(mockRecruitee).not.toHaveBeenCalled();
  });

  it("falls back all the way to Arbeitnow, searched by company label rather than token", async () => {
    vi.mocked(mockGreenhouse).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockAshby).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockLever).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockRecruitee).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockArbeitnow).mockResolvedValueOnce(SAMPLE_JOBS);

    const jobs = await fetchJobsForCompany("Acme Corp", "acmecorp", undefined);

    expect(jobs).toBe(SAMPLE_JOBS);
    expect(mockArbeitnow).toHaveBeenCalledWith("Acme Corp");
  });

  it("throws BoardNotFoundError when every platform misses", async () => {
    vi.mocked(mockGreenhouse).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockAshby).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockLever).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockRecruitee).mockRejectedValueOnce(new BoardNotFoundError("nope"));
    vi.mocked(mockArbeitnow).mockRejectedValueOnce(new BoardNotFoundError("nope"));

    await expect(fetchJobsForCompany("Nobody", "nobody", undefined)).rejects.toBeInstanceOf(
      BoardNotFoundError,
    );
  });

  it("propagates a non-BoardNotFoundError immediately without trying further platforms", async () => {
    vi.mocked(mockGreenhouse).mockRejectedValueOnce(new Error("network down"));

    await expect(fetchJobsForCompany("Acme", "acme", undefined)).rejects.toThrow("network down");
    expect(mockAshby).not.toHaveBeenCalled();
  });
});
