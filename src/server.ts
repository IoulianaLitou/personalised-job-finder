import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import multer from "multer";
import {
  BoardNotFoundError,
  fetchJobsForCompany,
  PLATFORM_LABELS,
  PRESET_COMPANIES,
  type Job,
  type JobSource,
} from "./sources/index.js";
import {
  dateCutoff,
  matchesLocation,
  matchesTitle,
  slugifyCompanyName,
  type DatePostedOption,
  type LocationOption,
} from "./search-filters.js";
import {
  extractCvText,
  getCv,
  getOrCreateSessionId,
  setCv,
  UnsupportedCvFormatError,
} from "./cv/index.js";
import {
  getCachedRanking,
  hashCvText,
  rankJobsForCv,
  semanticTitleFilter,
  setCachedRanking,
  tailorResumeForJob,
  type RankingItem,
} from "./ai/index.js";
import { generateResumePdf, type ResumeSection } from "./resume-pdf/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT ?? 3000;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

app.use(cookieParser());
app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/companies", (_req, res) => {
  res.json(PRESET_COMPANIES);
});

function splitCsv(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const companyByToken = new Map(PRESET_COMPANIES.map((c) => [c.token, c]));

// Bounds the cost of one semantic-search request regardless of how many
// title-filter-excluded jobs a search turns up.
const MAX_SEMANTIC_CANDIDATES = 400;

app.get("/api/jobs", async (req, res) => {
  const datePosted = (req.query.datePosted as DatePostedOption) || "24h";
  const customDays = req.query.customDays
    ? Number(req.query.customDays)
    : undefined;
  const location = (req.query.location as LocationOption) || "bay_area";
  const customLocation = req.query.customLocation as string | undefined;
  const targetTitle = (req.query.targetTitle as string | undefined)?.trim();

  const presetTokens = splitCsv(req.query.companies);
  const otherCompanyNames = splitCsv(req.query.otherCompanies);

  if (presetTokens.length === 0 && otherCompanyNames.length === 0) {
    res.status(400).json({ error: "Select at least one company." });
    return;
  }

  const cutoff = dateCutoff(datePosted, customDays);

  const targets: { label: string; token: string; source?: JobSource }[] = [
    ...presetTokens.map((token) => {
      const preset = companyByToken.get(token);
      return { label: preset?.label ?? token, token, source: preset?.source };
    }),
    ...otherCompanyNames.map((name) => ({
      label: name,
      token: slugifyCompanyName(name),
      source: undefined,
    })),
  ];

  const errors: { company: string; message: string }[] = [];
  // Date/location matches only — title filtering happens after the fetch so
  // semantic search (below) can still consider jobs the keyword filter drops.
  const dateLocationMatches: (Job & { company_name: string })[] = [];
  // Total jobs fetched per company before any filtering, so we can tell the
  // difference between "no jobs at all" and "jobs exist but none matched
  // your filters" — the latter looks identical to a bug otherwise.
  const rawCounts = new Map<string, number>();

  await Promise.all(
    targets.map(async ({ label, token, source }) => {
      try {
        const jobs = await fetchJobsForCompany(label, token, source);
        rawCounts.set(label, (rawCounts.get(label) ?? 0) + jobs.length);
        for (const job of jobs) {
          const postedAt = new Date(job.first_published ?? job.updated_at);
          if (
            postedAt >= cutoff &&
            matchesLocation(job.location?.name ?? "", location, customLocation)
          ) {
            dateLocationMatches.push({ ...job, company_name: job.company_name ?? label });
          }
        }
      } catch (err) {
        const platform = source
          ? PLATFORM_LABELS[source]
          : "Greenhouse, Ashby, Lever, Recruitee, or Arbeitnow";
        const message =
          err instanceof BoardNotFoundError
            ? `Could not find a ${platform} board for "${label}" (tried token "${token}")`
            : err instanceof Error
              ? err.message
              : String(err);
        errors.push({ company: label, message });
      }
    }),
  );

  let results = targetTitle
    ? dateLocationMatches.filter((job) => matchesTitle(job.title, targetTitle))
    : dateLocationMatches;

  const useSemanticTitleSearch =
    req.query.semanticTitleSearch === "true" && !!targetTitle;
  if (useSemanticTitleSearch) {
    const matchedUrls = new Set(results.map((j) => j.absolute_url));
    const remaining = dateLocationMatches
      .filter((j) => !matchedUrls.has(j.absolute_url))
      .slice(0, MAX_SEMANTIC_CANDIDATES);

    if (remaining.length > 0) {
      try {
        const matchedIndices = await semanticTitleFilter({
          targetTitle: targetTitle!,
          candidateTitles: remaining.map((j) => j.title),
        });
        results = [...results, ...remaining.filter((_, i) => matchedIndices.has(i))];
      } catch (err) {
        // Semantic search is a best-effort enhancement layered on top of the
        // deterministic filter above — don't fail the whole search over it
        // (e.g. no API key configured).
        console.warn(
          "Semantic title search failed, continuing without it:",
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  results.sort((a, b) => {
    const aDate = new Date(a.first_published ?? a.updated_at).getTime();
    const bDate = new Date(b.first_published ?? b.updated_at).getTime();
    return bDate - aDate;
  });

  const matchedLabels = new Set(results.map((j) => j.company_name));
  const notices: { company: string; message: string }[] = [];
  for (const [label, rawCount] of rawCounts) {
    if (rawCount === 0 || matchedLabels.has(label)) continue;
    const filterParts = ["date posted", "location"];
    if (targetTitle) filterParts.push("title");
    notices.push({
      company: label,
      message: `${label} has ${rawCount} open role${rawCount === 1 ? "" : "s"}, but none matched your current filters (${filterParts.join(", ")}). Try broadening your date range or location.`,
    });
  }

  res.json({ jobs: results, errors, notices });
});

app.post("/api/cv", upload.single("cv"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "Upload a CV file (PDF, DOCX, or text)." });
    return;
  }

  try {
    const text = await extractCvText(
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname,
    );
    if (!text) {
      res.status(400).json({ error: "Couldn't extract any text from that file." });
      return;
    }

    const sessionId = getOrCreateSessionId(req, res);
    setCv(sessionId, { text, filename: req.file.originalname });

    res.json({
      filename: req.file.originalname,
      wordCount: text.split(/\s+/).filter(Boolean).length,
    });
  } catch (err) {
    const message =
      err instanceof UnsupportedCvFormatError
        ? err.message
        : `Failed to read CV: ${err instanceof Error ? err.message : String(err)}`;
    res.status(400).json({ error: message });
  }
});

app.get("/api/cv", (req, res) => {
  const sessionId = req.cookies?.cv_session as string | undefined;
  const cv = sessionId ? getCv(sessionId) : undefined;
  res.json(cv ? { hasCv: true, filename: cv.filename } : { hasCv: false });
});

// Returns the uploaded CV's own text back to its owner, for display
// alongside the tailored draft. Not used for the lightweight status check
// above, so it's not fetched on every page load.
app.get("/api/cv/text", (req, res) => {
  const sessionId = req.cookies?.cv_session as string | undefined;
  const cv = sessionId ? getCv(sessionId) : undefined;
  if (!cv) {
    res.status(400).json({ error: "No CV uploaded yet." });
    return;
  }
  res.json({ text: cv.text, filename: cv.filename });
});

app.post("/api/jobs/rank", async (req, res) => {
  const jobs = req.body?.jobs as
    | (Job & { company_name?: string })[]
    | undefined;
  const targetTitle = (req.body?.targetTitle as string | undefined)?.trim();
  const forceRefresh = req.body?.forceRefresh === true;

  if (!Array.isArray(jobs) || jobs.length === 0) {
    res.status(400).json({ error: "Provide a non-empty list of jobs to rank." });
    return;
  }

  const sessionId = getOrCreateSessionId(req, res);
  const cv = getCv(sessionId);

  if (!cv && !targetTitle) {
    res.status(400).json({
      error: "Upload a CV and/or provide a target job title to rank against.",
    });
    return;
  }

  const cvHash = hashCvText(cv?.text);
  const targetTitleKey = (targetTitle ?? "").toLowerCase();

  // A job's URL, not its title or per-platform id, is what identifies "the
  // same posting" across searches and across job-board platforms.
  const cachedRankings: RankingItem[] = [];
  const uncachedJobs: (Job & { company_name?: string })[] = [];
  for (const job of jobs) {
    const hit =
      !forceRefresh &&
      getCachedRanking(sessionId, job.absolute_url, cvHash, targetTitleKey);
    if (hit) {
      cachedRankings.push(hit);
    } else {
      uncachedJobs.push(job);
    }
  }

  try {
    let freshRankings: RankingItem[] = [];
    if (uncachedJobs.length > 0) {
      freshRankings = await rankJobsForCv({
        cvText: cv?.text,
        jobs: uncachedJobs,
        targetTitle: targetTitle || undefined,
      });
      for (const ranking of freshRankings) {
        setCachedRanking(sessionId, cvHash, targetTitleKey, ranking);
      }
    }
    res.json({ rankings: [...cachedRankings, ...freshRankings] });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to rank jobs.",
    });
  }
});

app.post("/api/tailor", async (req, res) => {
  const job = req.body?.job as (Job & { company_name?: string }) | undefined;
  const additionalInfo = (req.body?.additionalInfo as string | undefined)?.trim();

  if (!job || typeof job.title !== "string") {
    res.status(400).json({ error: "Provide the job to tailor the resume for." });
    return;
  }

  const sessionId = req.cookies?.cv_session as string | undefined;
  const cv = sessionId ? getCv(sessionId) : undefined;
  if (!cv) {
    res.status(400).json({ error: "Upload a CV before tailoring it for a job." });
    return;
  }

  try {
    const result = await tailorResumeForJob({
      cvText: cv.text,
      job,
      additionalInfo: additionalInfo || undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to tailor resume.",
    });
  }
});

app.post("/api/tailor/pdf", async (req, res) => {
  const name = req.body?.name as string | undefined;
  const contactLine = req.body?.contactLine as string | undefined;
  const sections = req.body?.sections as ResumeSection[] | undefined;
  const filenameInput = req.body?.filename as string | undefined;

  if (!name || !Array.isArray(sections)) {
    res.status(400).json({ error: "Provide structured resume data to export." });
    return;
  }

  const filename = (filenameInput || "tailored-resume.pdf").replace(
    /[^a-zA-Z0-9_.-]/g,
    "_",
  );

  const buffer = await generateResumePdf({ name, contactLine, sections });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(buffer);
});

app.listen(PORT, () => {
  console.log(`Personalized Job Finder listening on http://localhost:${PORT}`);
});
