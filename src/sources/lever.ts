import { BoardNotFoundError, type Job } from "./types.js";
import { stripHtml } from "../strip-html.js";
import { extractSalaryFromText } from "./salary.js";

interface RawLeverJob {
  id: string;
  text: string;
  createdAt: number;
  hostedUrl: string;
  categories?: { location?: string };
  descriptionPlain?: string;
  description?: string;
}

export async function fetchJobsForBoard(token: string): Promise<Job[]> {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json`;
  const res = await fetch(url);
  if (res.status === 404) {
    throw new BoardNotFoundError(`No Lever board found for token "${token}"`);
  }
  if (!res.ok) {
    throw new Error(`Lever API error for board "${token}": ${res.status}`);
  }
  const jobs = (await res.json()) as RawLeverJob[];
  return jobs.map((job) => {
    const publishedAt = new Date(job.createdAt).toISOString();
    const content = job.description ?? job.descriptionPlain;
    return {
      id: job.id,
      title: job.text,
      absolute_url: job.hostedUrl,
      updated_at: publishedAt,
      first_published: publishedAt,
      location: { name: job.categories?.location ?? "" },
      content,
      salary: content ? extractSalaryFromText(stripHtml(content)) : undefined,
      source: "lever" as const,
    };
  });
}
