export type JobSource = "greenhouse" | "ashby" | "lever" | "recruitee" | "arbeitnow";

export interface Job {
  id: string;
  title: string;
  absolute_url: string;
  updated_at: string;
  first_published?: string;
  location: { name: string };
  company_name?: string;
  content?: string;
  salary?: string;
  source: JobSource;
}

export class BoardNotFoundError extends Error {}
