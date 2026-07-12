import { BoardNotFoundError, type Job } from "./types.js";

interface RawRecruiteeSalary {
  min?: string | number | null;
  max?: string | number | null;
  period?: string | null;
  currency?: string | null;
}

interface RawRecruiteeOffer {
  id: number;
  title: string;
  careers_url: string;
  city?: string;
  country?: string;
  location?: string;
  created_at: string;
  published_at?: string;
  description?: string;
  requirements?: string;
  salary?: RawRecruiteeSalary;
}

function formatSalary(salary: RawRecruiteeSalary | undefined): string | undefined {
  if (!salary?.min || !salary?.max) return undefined;
  const min = Number(salary.min);
  const max = Number(salary.max);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max <= 0) {
    return undefined;
  }
  const currency = salary.currency ?? "";
  const period = salary.period ? `/${salary.period}` : "";
  return `${currency} ${min.toLocaleString("en-US")} – ${currency} ${max.toLocaleString("en-US")}${period}`.trim();
}

export async function fetchJobsForBoard(token: string): Promise<Job[]> {
  const url = `https://${encodeURIComponent(token)}.recruitee.com/api/offers/`;
  const res = await fetch(url);
  if (res.status === 404) {
    throw new BoardNotFoundError(`No Recruitee board found for token "${token}"`);
  }
  if (!res.ok) {
    throw new Error(`Recruitee API error for board "${token}": ${res.status}`);
  }
  const data = (await res.json()) as { offers?: RawRecruiteeOffer[] };
  return (data.offers ?? []).map((offer) => {
    const publishedAt = offer.published_at ?? offer.created_at;
    return {
      id: String(offer.id),
      title: offer.title,
      absolute_url: offer.careers_url,
      updated_at: publishedAt,
      first_published: publishedAt,
      location: { name: offer.location ?? offer.city ?? offer.country ?? "" },
      content: [offer.description, offer.requirements].filter(Boolean).join("\n\n"),
      salary: formatSalary(offer.salary),
      source: "recruitee" as const,
    };
  });
}
