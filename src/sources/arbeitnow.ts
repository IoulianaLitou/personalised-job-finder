import { BoardNotFoundError, type Job } from "./types.js";

interface RawArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description?: string;
  url: string;
  location?: string;
  created_at: number; // unix seconds
}

// Arbeitnow is a general job-board aggregator, not a per-company ATS — there's
// no per-company endpoint. We scan the global feed (paginated, sorted
// newest-first per Arbeitnow's own docs) and keep only postings matching the
// requested company name. Capped at 10 pages (~1000 most-recent listings
// across all companies) to bound cost per lookup.
const MAX_PAGES = 10;

// Short-lived shared cache: Arbeitnow's own terms ask API users not to abuse
// the feed, and it says results are "updated every hour" anyway, so a few
// minutes of staleness costs nothing while saving redundant fetches when a
// search selects multiple Arbeitnow companies at once.
const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedPages: RawArbeitnowJob[][] | null = null;
let cachedAt = 0;

async function getFeedPages(): Promise<RawArbeitnowJob[][]> {
  if (cachedPages && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedPages;
  }
  const pages: RawArbeitnowJob[][] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(`https://arbeitnow.com/api/job-board-api?page=${page}`);
    if (!res.ok) break;
    const data = (await res.json()) as { data?: RawArbeitnowJob[] };
    const jobs = data.data ?? [];
    if (jobs.length === 0) break;
    pages.push(jobs);
  }
  cachedPages = pages;
  cachedAt = Date.now();
  return pages;
}

export async function fetchJobsForBoard(companyName: string): Promise<Job[]> {
  const target = companyName.trim().toLowerCase();
  const pages = await getFeedPages();

  const matches: Job[] = [];
  for (const jobs of pages) {
    for (const job of jobs) {
      if (job.company_name.trim().toLowerCase() !== target) continue;
      const publishedAt = new Date(job.created_at * 1000).toISOString();
      matches.push({
        id: job.slug,
        title: job.title,
        absolute_url: job.url,
        updated_at: publishedAt,
        first_published: publishedAt,
        location: { name: job.location ?? "" },
        content: job.description,
        source: "arbeitnow" as const,
      });
    }
  }

  if (matches.length === 0) {
    throw new BoardNotFoundError(
      `No Arbeitnow postings found for company "${companyName}" (in the ${MAX_PAGES * 100} most recent listings)`,
    );
  }
  return matches;
}
