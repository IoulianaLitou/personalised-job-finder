import { BoardNotFoundError, type Job } from "./types.js";
import { stripHtml } from "../strip-html.js";
import { extractSalaryFromText } from "./salary.js";

interface RawGreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  updated_at: string;
  first_published?: string;
  location: { name: string };
  content?: string;
}

export async function fetchJobsForBoard(token: string): Promise<Job[]> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`;
  const res = await fetch(url);
  if (res.status === 404) {
    throw new BoardNotFoundError(
      `No Greenhouse board found for token "${token}"`,
    );
  }
  if (!res.ok) {
    throw new Error(`Greenhouse API error for board "${token}": ${res.status}`);
  }
  const data = (await res.json()) as { jobs?: RawGreenhouseJob[] };
  return (data.jobs ?? []).map((job) => ({
    id: String(job.id),
    title: job.title,
    absolute_url: job.absolute_url,
    updated_at: job.updated_at,
    first_published: job.first_published,
    location: job.location,
    content: job.content,
    // No structured compensation field from Greenhouse; best-effort scan of
    // the description text, since many postings include it due to
    // pay-transparency laws.
    salary: job.content ? extractSalaryFromText(stripHtml(job.content)) : undefined,
    source: "greenhouse" as const,
  }));
}
