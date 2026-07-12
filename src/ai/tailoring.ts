import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { stripHtml } from "../strip-html.js";
import type { Job } from "../sources/index.js";
import { getClient, truncate, withFriendlyAuthError } from "./client.js";

const MODEL = "claude-opus-4-8";

const ResumeEntrySchema = z.object({
  title: z.string(),
  organization: z.string(),
  location: z.string(),
  dates: z.string(),
  bullets: z.array(z.string()),
});

const ResumeSectionSchema = z.object({
  heading: z.string(),
  // Entry-based sections (Experience, Education, Projects) use `entries`;
  // flat sections (Summary, Skills) use `bullets` directly and leave
  // `entries` empty. Kept as two required (possibly-empty) arrays rather
  // than optional fields, since that's simpler for structured-output mode
  // to fill in reliably.
  entries: z.array(ResumeEntrySchema),
  bullets: z.array(z.string()),
});

const TailorResultSchema = z.object({
  name: z.string(),
  contactLine: z.string(),
  sections: z.array(ResumeSectionSchema),
  changesSummary: z.array(z.string()),
  estimatedAtsScore: z.number().min(0).max(100),
  gaps: z.array(z.string()),
  omissions: z.array(z.string()),
});

type ResumeEntry = z.infer<typeof ResumeEntrySchema>;
type ResumeSection = z.infer<typeof ResumeSectionSchema>;
type StructuredTailorResult = z.infer<typeof TailorResultSchema>;
export type TailorResult = StructuredTailorResult & { tailoredResume: string };

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

// Parses a free-form date range's START date (e.g. "Jan 2020 – Present",
// "2020 - 2022", "Summer 2019 to Mar 2021") into a sortable month index.
// Ambiguous/unparseable dates sort to the bottom rather than crashing or
// silently misordering entries.
export function parseStartMonthIndex(dates: string): number {
  const monthYear = dates.match(/([A-Za-z]{3,})\.?\s+(\d{4})/);
  if (monthYear) {
    const month = MONTH_INDEX[monthYear[1].slice(0, 3).toLowerCase()] ?? 0;
    return parseInt(monthYear[2], 10) * 12 + month;
  }
  const year = dates.match(/\d{4}/);
  if (year) return parseInt(year[0], 10) * 12;
  return -Infinity;
}

// Resumes conventionally list entries most-recent-first within each section
// (Experience, Education, Certifications, ...); ties/ambiguous dates are
// broken by start date per the same convention.
export function sortEntriesReverseChronological(entries: ResumeEntry[]): ResumeEntry[] {
  return [...entries].sort((a, b) => {
    const aOngoing = /present|current|ongoing|now\b/i.test(a.dates);
    const bOngoing = /present|current|ongoing|now\b/i.test(b.dates);
    if (aOngoing !== bOngoing) return aOngoing ? -1 : 1;
    return parseStartMonthIndex(b.dates) - parseStartMonthIndex(a.dates);
  });
}

function sortResumeSections(sections: ResumeSection[]): ResumeSection[] {
  return sections.map((section) => ({
    ...section,
    entries: sortEntriesReverseChronological(section.entries),
  }));
}

// Derives the flat text used for the chat display and for diffing against
// the original CV, from the same structured data the PDF renders — so the
// two views can never drift out of sync with each other.
export function flattenResume(result: StructuredTailorResult): string {
  const lines: string[] = [];
  if (result.name) lines.push(result.name);
  if (result.contactLine) lines.push(result.contactLine);
  for (const section of result.sections) {
    lines.push("", section.heading.toUpperCase());
    for (const entry of section.entries) {
      const header = [entry.title, entry.organization].filter(Boolean).join(" — ");
      const meta = [entry.location, entry.dates].filter(Boolean).join(" | ");
      lines.push([header, meta].filter(Boolean).join("    "));
      for (const bullet of entry.bullets) lines.push(`- ${bullet}`);
    }
    for (const bullet of section.bullets) lines.push(`- ${bullet}`);
  }
  return lines.join("\n").trim();
}

export async function tailorResumeForJob(params: {
  cvText: string;
  job: Job;
  additionalInfo?: string;
}): Promise<TailorResult> {
  const { cvText, job, additionalInfo } = params;

  const system = [
    "You are a resume-tailoring assistant helping a real candidate apply for a specific job.",
    "Restructure and rewrite their existing resume to maximize its match against the target job description, for an Applicant Tracking System (ATS). Return it as STRUCTURED DATA, not a single block of text, so it can be rendered as a clean, scannable PDF that a recruiter can skim in seconds.",
    "Structure rules:",
    "- name: the candidate's full name, taken from the original resume.",
    '- contactLine: one line of contact info (email, phone, location, links) separated by " · ", or "" if the resume has none.',
    "- sections: one entry per resume section, in the order they should appear (e.g. Summary, Experience, Education, Skills, Projects), using the candidate's own section names where sensible.",
    '- For sections that are lists of positions (Experience, Education, Projects): put each position in `entries`, with `title` (job title / degree), `organization` (company / school), `location`, `dates` (e.g. "Jan 2020 – Present"), and `bullets` (achievement bullets). Use "" for any of title/organization/location/dates that doesn\'t apply — never fabricate one that isn\'t in the source.',
    "- For flat sections (Summary, Skills): leave `entries` empty and put the content in the section's `bullets` (a Summary can be a single bullet).",
    '- omissions: short labels (e.g. "Job title: Marketing Intern at Acme (2015)" or "Certification: AWS Certified Solutions Architect") for any existing job title, certification, education/degree entry, or similarly substantive credential you were tempted to fully leave out of this tailored version because it seemed less relevant to this role. Empty array if you didn\'t consider removing anything.',
    "Strict rules, do not break these:",
    "1. Never invent, exaggerate, or imply any employer, title, date, tool, certification, metric, or accomplishment that is not explicitly present in the candidate's original resume or in the additional information they confirmed.",
    "2. You may reorder sections/bullets, rephrase wording, surface relevant existing keywords more prominently, and quantify achievements only using numbers already present in the source material.",
    "3. If the job needs something not evidenced anywhere in the provided material, do not fabricate it — list it in gaps instead.",
    '4. Never fully remove an existing job title, certification, degree, or other substantive credential entry without the candidate\'s confirmation. If you\'d cut one because it looks less relevant, keep a minimal version of it in the resume for now and describe it in `omissions` instead of deleting it. Only actually remove an item once the candidate\'s additional info explicitly confirms it (e.g. "Confirmed OK to omit: X") — and don\'t list it in `omissions` again once resolved either way. If additional info says to keep an item (e.g. "Keep this in the resume, do not omit it: X"), keep it and don\'t re-list it in `omissions`.',
    "5. Keep the overall length appropriate for a professional resume — aim for content that reads comfortably on 1-2 pages at a normal font size. For older or less-relevant roles, this usually means trimming to 1-2 tight bullets (or none) rather than the full detail you'd give the most relevant/recent roles — that's fine to do without asking, since it's condensing, not removing, the entry (rule 4's confirmation requirement is only for cutting an entire entry, not shortening its bullets).",
    "6. changesSummary must plainly describe what you changed and why, so the candidate can verify nothing was invented.",
    "7. estimatedAtsScore (0-100) is your honest estimate of how well the TAILORED resume now matches the job — do not inflate it.",
  ].join("\n");

  const userContent = [
    `Job title: ${job.title}`,
    `Company: ${job.company_name ?? "Unknown"}`,
    `Job description:\n${truncate(stripHtml(job.content ?? ""), 8000)}`,
    "",
    `Candidate's original resume:\n${cvText}`,
    additionalInfo
      ? `\nAdditional context from the candidate — answers to clarifying questions, confirmations about what to keep or omit, and/or free-form feedback on a previous draft (true and safe to use, even if not in the original resume text):\n${additionalInfo}`
      : "",
  ].join("\n");

  const response = await withFriendlyAuthError(() =>
    getClient().messages.parse({
      model: MODEL,
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: {
        effort: "high",
        format: zodOutputFormat(TailorResultSchema),
      },
      system,
      messages: [{ role: "user", content: userContent }],
    }),
  );

  if (!response.parsed_output) {
    throw new Error("Claude did not return a parseable tailoring response.");
  }
  const structured = {
    ...response.parsed_output,
    sections: sortResumeSections(response.parsed_output.sections),
  };
  return { ...structured, tailoredResume: flattenResume(structured) };
}
