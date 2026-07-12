const form = document.getElementById("search-form");
const datePostedSelect = document.getElementById("datePosted");
const customDaysInput = document.getElementById("customDays");
const locationSelect = document.getElementById("location");
const customLocationInput = document.getElementById("customLocation");
const companyInput = document.getElementById("companyInput");
const companySuggestions = document.getElementById("companySuggestions");
const companyChips = document.getElementById("companyChips");
const targetTitleInput = document.getElementById("targetTitle");
const semanticTitleSearchInput = document.getElementById("semanticTitleSearch");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const rankBtn = document.getElementById("rankBtn");
const rerankBtn = document.getElementById("rerankBtn");

const cvFileInput = document.getElementById("cvFile");
const cvUploadBtn = document.getElementById("cvUploadBtn");
const cvStatusEl = document.getElementById("cvStatus");

let currentJobs = [];
let hasCv = false;
let allCompanies = [];
let selectedCompanies = []; // { label, token: string | null }
let selectedJobUrls = new Set(); // absolute_url of jobs picked for ranking
let currentSort = null; // { key: "company"|"salary"|"posted"|"match", direction: "asc"|"desc" }
let currentNotices = []; // [{ company, message }] — companies with jobs that all got filtered out

const PLATFORM_LABELS = {
  greenhouse: "Greenhouse",
  ashby: "Ashby",
  lever: "Lever",
  recruitee: "Recruitee",
  arbeitnow: "Arbeitnow",
};

const SORT_LABELS = { company: "Company", salary: "Salary", posted: "Posted", match: "Match" };
// First click on a column sorts in whichever direction is most useful to see
// first (A-Z for names, but highest-first for salary/match/recency).
const SORT_DEFAULT_DIRECTION = { company: "asc", salary: "desc", posted: "desc", match: "desc" };

function matchScoreOf(job) {
  const ats = typeof job.atsScore === "number" ? job.atsScore : null;
  const title = typeof job.titleRelevance === "number" ? job.titleRelevance : null;
  if (ats !== null && title !== null) return ats * 0.7 + title * 0.3;
  if (ats !== null) return ats;
  if (title !== null) return title;
  return null;
}

function parseSalaryMidpoint(salary) {
  if (!salary) return null;
  const nums = salary.replace(/,/g, "").match(/\d+(\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  return nums.map(Number).reduce((a, b) => a + b, 0) / nums.length;
}

function sortValueOf(job, key) {
  switch (key) {
    case "company":
      return (job.company_name || "").toLowerCase();
    case "salary":
      return parseSalaryMidpoint(job.salary);
    case "posted":
      return new Date(job.first_published ?? job.updated_at).getTime();
    case "match":
      return matchScoreOf(job);
    default:
      return null;
  }
}

// Jobs missing the sorted-on value (no salary, no match score yet, ...)
// always sink to the bottom, regardless of sort direction.
function sortJobs(jobs, key, direction) {
  const mult = direction === "asc" ? 1 : -1;
  return [...jobs].sort((a, b) => {
    const av = sortValueOf(a, key);
    const bv = sortValueOf(b, key);
    const aMissing = av === null || av === undefined || Number.isNaN(av);
    const bMissing = bv === null || bv === undefined || Number.isNaN(bv);
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    if (typeof av === "string") return av.localeCompare(bv) * mult;
    return (av - bv) * mult;
  });
}

function sortHeaderHtml(key) {
  const active = currentSort?.key === key;
  // A neutral icon sits on every sortable header at all times so it's
  // discoverable before the first click — otherwise there's no visible
  // affordance that the column is sortable at all (only a hover color
  // change, which most people won't stumble onto).
  const icon = active ? (currentSort.direction === "asc" ? "▲" : "▼") : "⇅";
  const activeClass = active ? " sort-active" : "";
  return `<th class="sortable${activeClass}" data-sort-key="${key}">${SORT_LABELS[key]} <span class="sort-icon">${icon}</span></th>`;
}

function toggleVisibility(select, input, triggerValue) {
  input.classList.toggle("hidden", select.value !== triggerValue);
}

datePostedSelect.addEventListener("change", () =>
  toggleVisibility(datePostedSelect, customDaysInput, "other"),
);
locationSelect.addEventListener("change", () =>
  toggleVisibility(locationSelect, customLocationInput, "other"),
);

async function loadCompanies() {
  const res = await fetch("/api/companies");
  allCompanies = await res.json();
}

function renderCompanyChips() {
  companyChips.innerHTML = "";
  for (const company of selectedCompanies) {
    const li = document.createElement("li");
    li.className = "chip-company";
    li.textContent = company.label;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "×";
    removeBtn.setAttribute("aria-label", `Remove ${company.label}`);
    removeBtn.addEventListener("click", () => {
      selectedCompanies = selectedCompanies.filter((c) => c !== company);
      renderCompanyChips();
    });
    li.appendChild(removeBtn);
    companyChips.appendChild(li);
  }
}

function hideCompanySuggestions() {
  companySuggestions.classList.add("hidden");
  companySuggestions.innerHTML = "";
}

function addCompany(company) {
  const alreadyPicked = selectedCompanies.some(
    (c) => c.label.toLowerCase() === company.label.toLowerCase(),
  );
  if (!alreadyPicked) {
    selectedCompanies.push(company);
    renderCompanyChips();
  }
  companyInput.value = "";
  companyInput.focus();
  renderCompanySuggestions();
}

function renderCompanySuggestions() {
  const query = companyInput.value.trim().toLowerCase();
  const pickedLabels = new Set(
    selectedCompanies.map((c) => c.label.toLowerCase()),
  );
  // No cap here: the dropdown scrolls (see .suggestions in style.css), and
  // capping this hid most of the catalog when browsing with an empty query
  // (only the first N companies alphabetically would ever show).
  const matches = allCompanies
    .filter((c) => !pickedLabels.has(c.label.toLowerCase()))
    .filter((c) => !query || c.label.toLowerCase().includes(query));

  if (matches.length === 0) {
    hideCompanySuggestions();
    return;
  }

  companySuggestions.innerHTML = "";
  for (const company of matches) {
    const li = document.createElement("li");
    li.textContent = company.label;
    li.addEventListener("mousedown", (event) => {
      event.preventDefault();
      addCompany(company);
    });
    companySuggestions.appendChild(li);
  }
  companySuggestions.classList.remove("hidden");
}

companyInput.addEventListener("input", renderCompanySuggestions);
companyInput.addEventListener("focus", renderCompanySuggestions);
companyInput.addEventListener("blur", hideCompanySuggestions);

companyInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== ",") return;
  event.preventDefault();
  const raw = companyInput.value.trim().replace(/,$/, "");
  if (!raw) return;
  const preset = allCompanies.find(
    (c) => c.label.toLowerCase() === raw.toLowerCase(),
  );
  addCompany(preset ?? { label: raw, token: null });
});

async function loadCvStatus() {
  const res = await fetch("/api/cv");
  const data = await res.json();
  hasCv = data.hasCv;
  cvStatusEl.textContent = hasCv
    ? `Using: ${data.filename}`
    : "No CV uploaded yet.";
}

cvUploadBtn.addEventListener("click", async () => {
  const file = cvFileInput.files[0];
  if (!file) {
    cvStatusEl.textContent = "Choose a file first.";
    return;
  }

  const formData = new FormData();
  formData.append("cv", file);

  cvStatusEl.textContent = "Uploading…";
  try {
    const res = await fetch("/api/cv", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) {
      cvStatusEl.textContent = data.error ?? "Upload failed.";
      return;
    }
    hasCv = true;
    cvStatusEl.textContent = `Using: ${data.filename} (${data.wordCount} words)`;
  } catch (err) {
    cvStatusEl.textContent = "Upload failed: " + err.message;
  }
});

const MAX_VISIBLE_SKILLS = 4;

function skillChipsHtml(skills, cls) {
  if (!skills || skills.length === 0) return "";
  const shown = skills.slice(0, MAX_VISIBLE_SKILLS);
  const rest = skills.slice(MAX_VISIBLE_SKILLS);
  const shownHtml = shown
    .map((s) => `<span class="chip ${cls}">${escapeHtml(s)}</span>`)
    .join("");
  const restHtml = rest
    .map((s) => `<span class="chip ${cls} chip-extra" style="display:none">${escapeHtml(s)}</span>`)
    .join("");
  const toggleHtml = rest.length
    ? `<button type="button" class="chip chip-more">+${rest.length} more</button>`
    : "";
  return shownHtml + restHtml + toggleHtml;
}

// Delegated once: the results table is rebuilt on every render, so this
// listener is attached to the (persistent) container rather than per-chip.
resultsEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".chip-more");
  if (!btn) return;
  const row = btn.closest(".match-row");
  const extras = Array.from(row.querySelectorAll(".chip-extra"));
  const expanding = extras[0]?.style.display === "none";
  extras.forEach((el) => {
    el.style.display = expanding ? "" : "none";
  });
  btn.textContent = expanding ? "Show less" : `+${extras.length} more`;
});

function matchCellHtml(job) {
  const badges = [
    scoreBadgeHtml("ATS", job.atsScore),
    scoreBadgeHtml("Title", job.titleRelevance),
  ]
    .filter(Boolean)
    .join(" ");
  const matched = skillChipsHtml(job.matchedSkills, "chip-match");
  const missing = skillChipsHtml(job.missingSkills, "chip-missing");
  const rows = [badges, matched, missing]
    .filter(Boolean)
    .map((html) => `<div class="match-row">${html}</div>`)
    .join("");
  return rows ? `<div class="match-cell">${rows}</div>` : "";
}

// Opens tailor.html as its own browser window. The job is handed off through
// a one-off localStorage key (rather than the URL) so it isn't size-limited
// and can't leak into browser history; the key is unique per click so two
// windows opened back-to-back can't race on a shared slot.
function openTailorWindow(job) {
  const jobKey = `tailorJob_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  localStorage.setItem(jobKey, JSON.stringify(job));
  window.open(
    `/tailor.html?jobKey=${encodeURIComponent(jobKey)}`,
    "_blank",
    "width=1200,height=900",
  );
}

function renderResults(jobs, errors) {
  resultsEl.innerHTML = "";

  // Collapsed by default (<details>, no JS needed) — with many companies
  // selected these lists can get long, and most of the time nobody needs to
  // read them immediately.
  if (errors.length > 0) {
    const errorBox = document.createElement("details");
    errorBox.className = "errors";
    errorBox.innerHTML =
      `<summary>${errors.length} compan${errors.length === 1 ? "y" : "ies"} could not be searched</summary>` +
      `<ul>${errors.map((e) => `<li>${escapeHtml(e.company)}: ${escapeHtml(e.message)}</li>`).join("")}</ul>`;
    resultsEl.appendChild(errorBox);
  }

  if (currentNotices.length > 0) {
    const noticeBox = document.createElement("details");
    noticeBox.className = "notices";
    noticeBox.innerHTML =
      `<summary>${currentNotices.length} compan${currentNotices.length === 1 ? "y" : "ies"} filtered out entirely</summary>` +
      `<ul>${currentNotices.map((n) => `<li>${escapeHtml(n.message)}</li>`).join("")}</ul>`;
    resultsEl.appendChild(noticeBox);
  }

  if (jobs.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No matching jobs found.";
    resultsEl.appendChild(empty);
    return;
  }

  const tableWrap = document.createElement("div");
  tableWrap.className = "table-wrap";

  const table = document.createElement("table");
  table.innerHTML = `
    <thead>
      <tr>
        <th><input type="checkbox" id="selectAllJobs" title="Select all" /></th>
        ${sortHeaderHtml("company")}<th>Title</th><th>Location</th>${sortHeaderHtml("salary")}${sortHeaderHtml("posted")}${sortHeaderHtml("match")}<th></th><th></th>
      </tr>
    </thead>
    <tbody></tbody>
  `;
  const tbody = table.querySelector("tbody");
  for (const job of jobs) {
    const postedAt = new Date(job.first_published ?? job.updated_at);
    const row = document.createElement("tr");
    const matchCell = matchCellHtml(job);
    const platformLabel = PLATFORM_LABELS[job.source] ?? job.source ?? "";
    const checked = selectedJobUrls.has(job.absolute_url) ? "checked" : "";
    const jobUrl = safeHref(job.absolute_url);
    row.innerHTML = `
      <td><input type="checkbox" class="job-select" data-job-url="${jobUrl}" ${checked} /></td>
      <td>${escapeHtml(job.company_name)} ${platformLabel ? `<span class="platform-tag">${platformLabel}</span>` : ""}</td>
      <td>${escapeHtml(job.title)}</td>
      <td>${escapeHtml(job.location?.name ?? "")}</td>
      <td class="salary-cell">${escapeHtml(job.salary ?? "—")}</td>
      <td>${postedAt.toLocaleString()}</td>
      <td>${matchCell}</td>
      <td><a href="${jobUrl}" target="_blank" rel="noopener">View</a></td>
      <td>${hasCv ? `<button type="button" class="tailor-btn" data-job-url="${jobUrl}">Tailor resume</button>` : ""}</td>
    `;
    tbody.appendChild(row);
  }
  tableWrap.appendChild(table);
  resultsEl.appendChild(tableWrap);

  table.querySelectorAll(".sortable").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.sortKey;
      currentSort =
        currentSort?.key === key
          ? { key, direction: currentSort.direction === "asc" ? "desc" : "asc" }
          : { key, direction: SORT_DEFAULT_DIRECTION[key] };
      currentJobs = sortJobs(currentJobs, currentSort.key, currentSort.direction);
      renderResults(currentJobs, []);
    });
  });

  resultsEl.querySelectorAll(".tailor-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const job = currentJobs.find((j) => j.absolute_url === btn.dataset.jobUrl);
      if (job) openTailorWindow(job);
    });
  });

  const selectAllCheckbox = resultsEl.querySelector("#selectAllJobs");
  const jobCheckboxes = resultsEl.querySelectorAll(".job-select");

  function updateSelectAllState() {
    const total = jobCheckboxes.length;
    const checkedCount = Array.from(jobCheckboxes).filter((cb) => cb.checked).length;
    selectAllCheckbox.checked = total > 0 && checkedCount === total;
    selectAllCheckbox.indeterminate = checkedCount > 0 && checkedCount < total;
  }

  jobCheckboxes.forEach((cb) => {
    cb.addEventListener("change", () => {
      if (cb.checked) selectedJobUrls.add(cb.dataset.jobUrl);
      else selectedJobUrls.delete(cb.dataset.jobUrl);
      updateSelectAllState();
    });
  });

  selectAllCheckbox.addEventListener("change", () => {
    jobCheckboxes.forEach((cb) => {
      cb.checked = selectAllCheckbox.checked;
      if (cb.checked) selectedJobUrls.add(cb.dataset.jobUrl);
      else selectedJobUrls.delete(cb.dataset.jobUrl);
    });
    updateSelectAllState();
  });

  updateSelectAllState();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (selectedCompanies.length === 0) {
    statusEl.textContent = "Add at least one company.";
    return;
  }

  const presetTokens = selectedCompanies
    .filter((c) => c.token)
    .map((c) => c.token);
  const otherCompanyNames = selectedCompanies
    .filter((c) => !c.token)
    .map((c) => c.label);

  const params = new URLSearchParams({
    datePosted: datePostedSelect.value,
    location: locationSelect.value,
  });
  if (datePostedSelect.value === "other" && customDaysInput.value) {
    params.set("customDays", customDaysInput.value);
  }
  if (locationSelect.value === "other" && customLocationInput.value) {
    params.set("customLocation", customLocationInput.value);
  }
  if (presetTokens.length > 0) {
    params.set("companies", presetTokens.join(","));
  }
  if (otherCompanyNames.length > 0) {
    params.set("otherCompanies", otherCompanyNames.join(","));
  }
  const targetTitle = targetTitleInput.value.trim();
  const useSemanticSearch = !!targetTitle && semanticTitleSearchInput.checked;
  if (targetTitle) {
    params.set("targetTitle", targetTitle);
    if (useSemanticSearch) {
      params.set("semanticTitleSearch", "true");
    }
  }

  statusEl.textContent = useSemanticSearch
    ? "Searching (including semantically related roles)…"
    : "Searching…";
  resultsEl.innerHTML = "";
  rankBtn.classList.add("hidden");
  rerankBtn.classList.add("hidden");

  try {
    const res = await fetch(`/api/jobs?${params.toString()}`);
    const data = await res.json();
    if (!res.ok) {
      statusEl.textContent = data.error ?? "Something went wrong.";
      return;
    }
    statusEl.textContent = `Found ${data.jobs.length} job(s).`;
    currentJobs = data.jobs;
    selectedJobUrls = new Set(data.jobs.map((j) => j.absolute_url));
    currentSort = null;
    currentNotices = data.notices ?? [];
    renderResults(data.jobs, data.errors);
    if (data.jobs.length > 0) rankBtn.classList.remove("hidden");
  } catch (err) {
    statusEl.textContent = "Request failed: " + err.message;
  }
});

async function rankJobs(forceRefresh) {
  const targetTitle = targetTitleInput.value.trim();
  if (!hasCv && !targetTitle) {
    statusEl.textContent =
      "Upload a CV and/or enter a target job title before ranking.";
    return;
  }

  const jobsToRank = currentJobs.filter((j) => selectedJobUrls.has(j.absolute_url));
  if (jobsToRank.length === 0) {
    statusEl.textContent = "Select at least one job to rank.";
    return;
  }

  statusEl.textContent = forceRefresh
    ? "Re-estimating jobs (ignoring cache)…"
    : "Ranking jobs…";
  try {
    const res = await fetch("/api/jobs/rank", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobs: jobsToRank,
        targetTitle: targetTitle || undefined,
        forceRefresh,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      statusEl.textContent = data.error ?? "Ranking failed.";
      return;
    }

    const byUrl = new Map(data.rankings.map((r) => [r.jobUrl, r]));
    currentJobs = currentJobs.map((job) =>
      byUrl.has(job.absolute_url) ? { ...job, ...byUrl.get(job.absolute_url) } : job,
    );

    currentSort = { key: "match", direction: "desc" };
    currentJobs = sortJobs(currentJobs, currentSort.key, currentSort.direction);

    statusEl.textContent = `Ranked ${jobsToRank.length} of ${currentJobs.length} job(s).`;
    renderResults(currentJobs, []);
    rerankBtn.classList.remove("hidden");
  } catch (err) {
    statusEl.textContent = "Ranking failed: " + err.message;
  }
}

rankBtn.addEventListener("click", () => rankJobs(false));
rerankBtn.addEventListener("click", () => rankJobs(true));

loadCompanies();
loadCvStatus();
