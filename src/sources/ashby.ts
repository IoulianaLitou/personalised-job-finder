import { BoardNotFoundError, type Job } from "./types.js";

interface RawAshbyCompensation {
  scrapeableCompensationSalarySummary?: string;
  compensationTierSummary?: string;
}

interface RawAshbyJob {
  id: string;
  title: string;
  jobUrl: string;
  publishedAt: string;
  location: string;
  isListed?: boolean;
  descriptionHtml?: string;
  descriptionPlain?: string;
  shouldDisplayCompensationOnJobPostings?: boolean;
  compensation?: RawAshbyCompensation;
}

function extractAshbySalary(job: RawAshbyJob): string | undefined {
  // Respect the company's own choice not to disclose compensation, even if
  // the field happens to be present in the API response.
  if (job.shouldDisplayCompensationOnJobPostings === false) return undefined;
  return (
    job.compensation?.scrapeableCompensationSalarySummary ??
    job.compensation?.compensationTierSummary
  );
}

export async function fetchJobsForBoard(token: string): Promise<Job[]> {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}?includeCompensation=true`;
  const res = await fetch(url);
  if (res.status === 404) {
    throw new BoardNotFoundError(`No Ashby board found for token "${token}"`);
  }
  if (!res.ok) {
    throw new Error(`Ashby API error for board "${token}": ${res.status}`);
  }
  const data = (await res.json()) as { jobs?: RawAshbyJob[] };
  return (data.jobs ?? []).map((job) => ({
    id: job.id,
    title: job.title,
    absolute_url: job.jobUrl,
    updated_at: job.publishedAt,
    first_published: job.publishedAt,
    location: { name: job.location },
    content: job.descriptionHtml ?? job.descriptionPlain,
    salary: extractAshbySalary(job),
    source: "ashby" as const,
  }));
}
