import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { stripHtml } from "../strip-html.js";
import type { Job } from "../sources/index.js";
import { getClient, truncate, withFriendlyAuthError } from "./client.js";

const MODEL = "claude-opus-4-8";

const RankingItemSchema = z.object({
  jobUrl: z.string(),
  atsScore: z.number().min(0).max(100).nullable(),
  titleRelevance: z.number().min(0).max(100).nullable(),
  matchedSkills: z.array(z.string()),
  missingSkills: z.array(z.string()),
});

const RankingResponseSchema = z.object({
  rankings: z.array(RankingItemSchema),
});

export type RankingItem = z.infer<typeof RankingItemSchema>;

export async function rankJobsForCv(params: {
  cvText?: string;
  jobs: Job[];
  targetTitle?: string;
}): Promise<RankingItem[]> {
  const { cvText, jobs, targetTitle } = params;

  const jobsPayload = jobs.map((job) => ({
    jobUrl: job.absolute_url,
    title: job.title,
    company: job.company_name ?? "",
    description: truncate(stripHtml(job.content ?? ""), 6000),
  }));

  const instructions = [
    "You are an ATS (applicant tracking system) matching assistant.",
    "You are given a list of job postings as JSON, and optionally a candidate resume and/or a target job title.",
    // jobUrl is each posting's unique URL — the only stable identifier across
    // job boards from different platforms, unlike titles or per-platform ids.
    "Return one ranking entry per job, in the same order, identified by jobUrl (echo it back exactly as given).",
    cvText
      ? "For each job, estimate atsScore (0-100): how well the resume's evidenced skills, experience, seniority, and domain align with the job's stated requirements. List job requirements the resume clearly evidences as matchedSkills, and requirements it does not evidence as missingSkills. Be honest and specific — do not assume skills that aren't stated or clearly implied."
      : "No resume was provided. Set atsScore to null and matchedSkills/missingSkills to empty arrays for every job.",
    targetTitle
      ? `Also estimate titleRelevance (0-100): how closely each job's title and role family match the target title "${targetTitle}", considering seniority and function, not just literal string overlap.`
      : "No target title was provided. Set titleRelevance to null for every job.",
  ].join("\n");

  const response = await withFriendlyAuthError(() =>
    getClient().messages.parse({
      model: MODEL,
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: {
        effort: "high",
        format: zodOutputFormat(RankingResponseSchema),
      },
      system: instructions,
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            resume: cvText ?? null,
            targetTitle: targetTitle ?? null,
            jobs: jobsPayload,
          }),
        },
      ],
    }),
  );

  if (!response.parsed_output) {
    throw new Error("Claude did not return a parseable ranking response.");
  }
  return response.parsed_output.rankings;
}
