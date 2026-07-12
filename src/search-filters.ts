export const DATE_POSTED_OPTIONS = ["24h", "3d", "7d", "30d", "other"] as const;
export type DatePostedOption = (typeof DATE_POSTED_OPTIONS)[number];

const DATE_POSTED_DAYS: Record<Exclude<DatePostedOption, "other">, number> = {
  "24h": 1,
  "3d": 3,
  "7d": 7,
  "30d": 30,
};

export function dateCutoff(
  option: DatePostedOption,
  customDays?: number,
): Date {
  const days =
    option === "other" ? (customDays ?? 1) : DATE_POSTED_DAYS[option];
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export const LOCATION_OPTIONS = ["san_francisco", "bay_area", "other"] as const;
export type LocationOption = (typeof LOCATION_OPTIONS)[number];

// Substring keywords matched case-insensitively against a job's location name.
const BAY_AREA_KEYWORDS = [
  "san francisco",
  "oakland",
  "san jose",
  "berkeley",
  "palo alto",
  "mountain view",
  "sunnyvale",
  "fremont",
  "santa clara",
  "redwood city",
  "menlo park",
  "san mateo",
  "cupertino",
  "emeryville",
  "san rafael",
  "walnut creek",
  "pleasanton",
  "south san francisco",
  "bay area",
  "daly city",
  "burlingame",
  "foster city",
  "milpitas",
];

export function matchesLocation(
  jobLocation: string,
  option: LocationOption,
  customLocation?: string,
): boolean {
  const loc = jobLocation.toLowerCase();
  if (option === "san_francisco") return loc.includes("san francisco");
  if (option === "bay_area")
    return BAY_AREA_KEYWORDS.some((keyword) => loc.includes(keyword));
  if (option === "other")
    return (
      !!customLocation && loc.includes(customLocation.trim().toLowerCase())
    );
  return false;
}

// Best-effort guess at a Greenhouse board token from a free-typed company name.
export function slugifyCompanyName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// Seniority/filler words stripped before falling back to word-overlap
// matching, so "Senior Backend Engineer" still matches a posting titled
// just "Backend Engineer II".
const TITLE_STOPWORDS = new Set([
  "senior", "sr", "staff", "principal", "lead", "junior", "jr",
  "i", "ii", "iii", "iv", "the", "of", "and", "a", "an",
]);

// Cheap, LLM-free title filter for the search itself (separate from the
// nuanced titleRelevance scoring an LLM does during "Rank by match"). Tries
// an exact phrase match first, then falls back to any significant word
// overlapping, so it's forgiving of reordering/variants without being a
// full fuzzy matcher.
// Whole-word match, not a raw substring test — otherwise "account" would
// wrongly match "Accounting" (it's a prefix of it), "lead" would match
// "leadership", etc. \b works fine across the spaces in a multi-word phrase
// too, so this is used for both the exact-phrase and per-word checks below.
function containsWholeWord(haystack: string, needle: string): boolean {
  return new RegExp(`\\b${escapeRegExp(needle)}\\b`, "i").test(haystack);
}

export function matchesTitle(jobTitle: string, targetTitle: string): boolean {
  const target = targetTitle.trim().toLowerCase();
  if (!target) return true;

  const title = jobTitle.toLowerCase();
  if (containsWholeWord(title, target)) return true;

  const words = target
    .split(/[\s,/-]+/)
    .filter((w) => w.length > 1 && !TITLE_STOPWORDS.has(w));
  if (words.length === 0) return false;
  return words.some((w) => containsWholeWord(title, w));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
