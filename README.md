# Personalized Job Finder

Search live job postings across multiple job-board platforms, filter by
company/location/title (including AI-assisted semantic title matching),
rank results against your resume with Claude, and generate a resume tailored
to a specific role — as a real, downloadable PDF.

No jobs, resumes, or CVs are stored on disk. Uploaded CVs live in memory for
the length of your session (2 hours) and are then discarded.

## Features

- **Multi-platform job search** — Greenhouse, Ashby, Lever, Recruitee, and
  Arbeitnow, aggregated into one search. Pick from ~120 curated companies or
  type any company name (it's tried against every platform automatically).
- **Filters** — date posted, location (preset Bay Area/SF or any custom
  city), and job title (keyword match, plus an optional AI semantic-match
  pass for roles that are related but share no keywords). Results are
  sortable by company, salary, date posted, and match score; companies with
  postings that all got filtered out are called out separately from ones
  with no board found at all.
- **Salary visibility** — extracted from structured platform data where
  available (Ashby, Recruitee), or scanned from the job description text
  otherwise (Greenhouse, Lever).
- **CV matching** — upload a CV (PDF/DOCX/text) and rank search results by
  fit, with or without a target title. Rankings are cached per session so
  re-ranking the same jobs against the same CV doesn't re-spend tokens.
- **Resume tailoring** — opens in its own window: an interview-style chat
  walks through anything missing from your CV for a given role (and confirms
  before ever removing an existing job title, certification, or degree),
  then produces a tailored resume with changes highlighted inline and a
  clean, 2-page-max PDF download.

## Prerequisites

- Node.js 18+
- An [Anthropic API key](https://console.anthropic.com/) — only required for
  the AI-powered features (ranking, semantic title search, tailoring). Job
  search itself works without one.

## Setup

```sh
git clone <this-repo-url>
cd personalised-job-finder
npm install
cp .env.example .env
# then edit .env and set ANTHROPIC_API_KEY
```

## Running it

```sh
npm run dev      # dev server with auto-reload, http://localhost:3000
```

or for a production-style run:

```sh
npm run build    # compiles src/ -> dist/
npm start         # runs the compiled server
```

`PORT` defaults to 3000; set it in `.env` to change it.

## Testing

```sh
npm test          # run the test suite once
npm run test:watch # re-run on file changes
```

Tests cover the deterministic logic: search filtering, salary extraction,
each platform's raw-response mapping (with `fetch` mocked — no live network
calls), the multi-platform fallback chain, the ranking cache, resume
chronological sorting/flattening, and the PDF generator's page-count
guarantee. The functions that call the Claude API (ranking, semantic search,
tailoring) are exercised through manual end-to-end testing rather than unit
tests, since meaningfully testing them requires a real API key and produces
non-deterministic output — mocking the model's judgment wouldn't tell you
much.

## Project structure

```
src/
  sources/        Job-sourcing platforms package: one fetcher per platform
                   (greenhouse.ts, ashby.ts, lever.ts, recruitee.ts,
                   arbeitnow.ts) behind a shared Job type, a preset company
                   catalog, and a registry that tries platforms in order for
                   free-typed company names.
  ai/              Claude integration: ranking, semantic title search,
                   resume tailoring, and the ranking cache. Shares one
                   Anthropic client + friendly-auth-error wrapper.
  resume-pdf/      Structured resume data -> PDF bytes. No dependency on ai/
                   — pure rendering, including the "try progressively denser
                   layouts until it fits in 2 pages" logic.
  cv/              CV upload parsing (PDF/DOCX/text) and the in-memory,
                   TTL'd per-session CV store.
  search-filters.ts  Date/location/title filtering over search results.
  strip-html.ts    Shared HTML->text helper (used by sources/ for salary
                   scanning and by ai/ for prompt building).
  server.ts        Express app + routes; wires the packages above together.

public/            Static frontend (no build step) — the main search page
                   (index.html/app.js) and the resume-tailoring window,
                   which opens separately (tailor.html/tailor.js).
tests/             All automated tests, mirroring the src/ package layout
                   (tests/sources/, tests/ai/, tests/resume-pdf/,
                   tests/search-filters.test.ts).
```

Each package under `src/` exposes its public API through an `index.ts`
barrel file — import from `./sources/index.js`, not
`./sources/greenhouse.js`, from outside that folder.

## Security

This app fetches job listings from dozens of external, uncontrolled
job-board APIs by design, so its attack surface is broader than a typical
CRUD app's. What's already handled, and what's still on you if you deploy
it beyond local/personal use:

**Addressed:**

- **XSS from job-board content** — job titles, company names, locations,
  and salaries come from third-party APIs (Greenhouse, Ashby, Lever,
  Recruitee, Arbeitnow) with no sanitization on their end. All of it is
  HTML-escaped before insertion into the DOM (`escapeHtml` /
  `safeHref` in `public/shared.js`), and `absolute_url` values are
  restricted to `http(s)://` before being used as an `href` or data
  attribute, so a malicious listing can't inject a script or a
  `javascript:` link. The same escaping is applied to Claude-generated
  text (skill tags, tailoring change summaries) that's derived from
  external job descriptions.
- **Secrets** — `ANTHROPIC_API_KEY` is read server-side only
  (`src/ai/client.ts`) and never sent to the browser. `.env`, `.idea/`,
  and `.claude/` are gitignored so local keys and machine-specific config
  never get committed.
- **CV/session data** — CVs live in an in-memory `Map`, keyed by a random
  `httpOnly`, `sameSite: lax` session cookie, and are swept out after 2
  hours. Nothing is written to disk.
- **File uploads** — capped at 10 MB, accepted only as PDF/DOCX/plain
  text (checked by both mimetype and extension).

**Worth considering before running this anywhere other than your own
machine:**

- The session cookie isn't marked `secure`, so it'd be sent over plain
  HTTP if this were ever deployed without TLS in front of it. Add
  `secure: true` in `src/cv/session.ts` once it's behind HTTPS.
- There's no rate limiting on the AI endpoints (`/api/jobs/rank`,
  `/api/tailor`) or the job-search endpoint. Fine for single-user local
  use; if you expose this publicly, anyone with access could run up your
  Anthropic bill or hammer the job-board APIs on your behalf.
- No CORS restrictions are set — irrelevant for same-origin local use, but
  worth locking down if the API and frontend are ever split across
  origins.
- Dependencies aren't audited automatically here; run `npm audit` (or
  Dependabot/Renovate once this is on GitHub) periodically.

## Notes

- This app calls public job-board APIs directly from the server at request
  time — nothing is scraped or cached beyond a short in-memory TTL (search
  results themselves aren't cached at all; only Claude rankings and the
  Arbeitnow feed page are, both for a few hours/minutes respectively, to
  save tokens/requests on repeat searches).
- The preset company list only includes companies verified against each
  platform's live API at the time they were added — company career pages do
  change, so a stale token will show up as a normal "could not find a board"
  error rather than breaking the search.

## License

[MIT](LICENSE)
