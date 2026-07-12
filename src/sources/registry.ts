import { BoardNotFoundError, type Job, type JobSource } from "./types.js";
import { fetchJobsForBoard as fetchGreenhouseJobs } from "./greenhouse.js";
import { fetchJobsForBoard as fetchAshbyJobs } from "./ashby.js";
import { fetchJobsForBoard as fetchLeverJobs } from "./lever.js";
import { fetchJobsForBoard as fetchRecruiteeJobs } from "./recruitee.js";
import { fetchJobsForBoard as fetchArbeitnowJobs } from "./arbeitnow.js";

export const PLATFORM_LABELS: Record<JobSource, string> = {
  greenhouse: "Greenhouse",
  ashby: "Ashby",
  lever: "Lever",
  recruitee: "Recruitee",
  arbeitnow: "Arbeitnow",
};

// Preset companies carry a known source. Free-typed company names don't, so
// we try each token-based board in turn, then fall back to scanning the
// Arbeitnow aggregator by company name, before giving up.
export async function fetchJobsForCompany(
  label: string,
  token: string,
  source: JobSource | undefined,
): Promise<Job[]> {
  if (source === "greenhouse") return fetchGreenhouseJobs(token);
  if (source === "ashby") return fetchAshbyJobs(token);
  if (source === "lever") return fetchLeverJobs(token);
  if (source === "recruitee") return fetchRecruiteeJobs(token);
  if (source === "arbeitnow") return fetchArbeitnowJobs(label);

  const attempts = [
    () => fetchGreenhouseJobs(token),
    () => fetchAshbyJobs(token),
    () => fetchLeverJobs(token),
    () => fetchRecruiteeJobs(token),
    () => fetchArbeitnowJobs(label),
  ];
  for (let i = 0; i < attempts.length; i++) {
    try {
      return await attempts[i]();
    } catch (err) {
      if (err instanceof BoardNotFoundError && i < attempts.length - 1) continue;
      throw err;
    }
  }
  throw new BoardNotFoundError(`No board found for "${label}"`);
}
