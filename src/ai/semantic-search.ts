import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { getClient, withFriendlyAuthError } from "./client.js";

// Cheap classification task, not deep analysis, so this uses a smaller/
// faster model than ranking/tailoring. Haiku 4.5 doesn't support adaptive
// thinking or output_config.effort (both error), so neither is set here —
// omitting them just runs the model without thinking, which is fine for
// this task.
const FAST_MODEL = "claude-haiku-4-5";

const SemanticTitleMatchSchema = z.object({
  matchedIndices: z.array(z.number().int()),
});

// Finds candidate job titles that belong to the same job family as
// targetTitle even without shared keywords (e.g. "Safeguards Enforcement
// Analyst" and "Integrity & Authenticity" are both Trust & Safety roles).
// This is separate from the deterministic keyword filter in search-filters.ts,
// which callers should run first — this is for the remainder.
export async function semanticTitleFilter(params: {
  targetTitle: string;
  candidateTitles: string[];
}): Promise<Set<number>> {
  const { targetTitle, candidateTitles } = params;
  if (candidateTitles.length === 0) return new Set();

  const list = candidateTitles.map((t, i) => `${i}: ${t}`).join("\n");
  const system = [
    "You match job titles by job family / function, not literal keyword overlap.",
    "Given a target job title and a numbered list of candidate job titles, return the indices of every candidate that belongs to the same or a closely related job family as the target — even if it shares no common words.",
    'Example: "Safeguards Enforcement Analyst", "Integrity & Authenticity", and "Threat Analyst" are closely related (all Trust & Safety / platform-integrity roles) despite sharing no keywords.',
    'Be reasonably precise: don\'t include a candidate just because it shares a generic word like "Analyst" or "Engineer" if the underlying job function is unrelated.',
  ].join("\n");

  const response = await withFriendlyAuthError(() =>
    getClient().messages.parse({
      model: FAST_MODEL,
      max_tokens: 2000,
      output_config: {
        format: zodOutputFormat(SemanticTitleMatchSchema),
      },
      system,
      messages: [
        {
          role: "user",
          content: `Target title: ${targetTitle}\n\nCandidates:\n${list}`,
        },
      ],
    }),
  );

  if (!response.parsed_output) return new Set();
  return new Set(response.parsed_output.matchedIndices);
}
