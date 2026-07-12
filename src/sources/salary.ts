// Greenhouse and Lever have no structured compensation field, but many
// postings embed a pay range directly in the description text (US
// pay-transparency laws). This is a best-effort heuristic extraction, not a
// guarantee — absence of a match just means no salary is shown.
const AMOUNT = String.raw`\$\s?(\d{1,3}(?:,\d{3})+|\d{4,7}|\d{1,3}(?:\.\d+)?[Kk])`;
const RANGE_RE = new RegExp(`${AMOUNT}\\s*(?:-|–|—|to)\\s*\\$?\\s?(\\d{1,3}(?:,\\d{3})+|\\d{4,7}|\\d{1,3}(?:\\.\\d+)?[Kk])`);

const MIN_PLAUSIBLE_SALARY = 15_000;
const MAX_PLAUSIBLE_SALARY = 1_500_000;

function parseAmount(raw: string): number {
  const kMatch = raw.match(/^(\d+(?:\.\d+)?)[Kk]$/);
  if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1000);
  return Number(raw.replace(/,/g, ""));
}

function formatUsd(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}

export function extractSalaryFromText(text: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(RANGE_RE);
  if (!match) return undefined;

  const min = parseAmount(match[1]);
  const max = parseAmount(match[2]);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) return undefined;
  if (min < MIN_PLAUSIBLE_SALARY || max > MAX_PLAUSIBLE_SALARY) return undefined;

  return `${formatUsd(min)} – ${formatUsd(max)}`;
}
