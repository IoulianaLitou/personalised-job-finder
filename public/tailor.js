const tailorMetaEl = document.getElementById("tailorMeta");
const closeTailorBtn = document.getElementById("closeTailorBtn");
const originalCvTextEl = document.getElementById("originalCvText");
const tailorChatEl = document.getElementById("tailorChat");
const chatMessagesEl = document.getElementById("chatMessages");
const chatInputRow = document.getElementById("chatInputRow");
const chatAnswerInput = document.getElementById("chatAnswerInput");
const chatAnswerBtn = document.getElementById("chatAnswerBtn");
const chatSkipBtn = document.getElementById("chatSkipBtn");
const tailorReviewEl = document.getElementById("tailorReview");
const tailorScoreBadge = document.getElementById("tailorScoreBadge");
const highlightChangesBtn = document.getElementById("highlightChangesBtn");
const downloadPdfBtn = document.getElementById("downloadPdfBtn");
const afterTextEl = document.getElementById("afterText");
const tailorChangesEl = document.getElementById("tailorChanges");
const feedbackInput = document.getElementById("feedbackInput");
const feedbackBtn = document.getElementById("feedbackBtn");
const feedbackStatusEl = document.getElementById("feedbackStatus");

// The opener stashes the job under a one-off key (passed via ?jobKey=) right
// before calling window.open(), so two tailor windows opened in quick
// succession can't race on a single shared localStorage slot.
const jobKey = new URLSearchParams(window.location.search).get("jobKey");
const jobRaw = jobKey ? localStorage.getItem(jobKey) : null;
if (jobKey) localStorage.removeItem(jobKey);
const tailoringJob = jobRaw ? JSON.parse(jobRaw) : null;

let originalCvText = "";
let tailorQueue = []; // [{ kind: "gap" | "omission", text }]
let queueIndex = 0;
let tailorAnswers = [];
let finalTailorResult = null;
let highlightOn = true; // highlighted by default once the review appears

closeTailorBtn.addEventListener("click", () => window.close());

function addChatMessage(role, text) {
  const div = document.createElement("div");
  div.className = `chat-message ${role}`;
  div.textContent = text;
  chatMessagesEl.appendChild(div);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function showChatInput(show) {
  chatInputRow.classList.toggle("hidden", !show);
  if (show) chatAnswerInput.focus();
}

async function init() {
  tailorMetaEl.textContent = `Tailoring for ${tailoringJob.title} at ${tailoringJob.company_name}`;
  originalCvTextEl.textContent = "Loading your CV…";

  try {
    const cvRes = await fetch("/api/cv/text");
    const cvData = await cvRes.json();
    originalCvText = cvRes.ok ? cvData.text : "";
    originalCvTextEl.textContent = originalCvText || "Couldn't load your CV text.";
  } catch (err) {
    originalCvTextEl.textContent = "Couldn't load your CV text.";
  }

  addChatMessage("assistant", "Give me a moment while I draft a first tailored pass…");
  await runInitialTailor();
}

async function runInitialTailor() {
  try {
    const res = await fetch("/api/tailor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job: tailoringJob }),
    });
    const data = await res.json();
    if (!res.ok) {
      addChatMessage("assistant", data.error ?? "Tailoring failed.");
      return;
    }
    finalTailorResult = data;
    // Omissions first: confirming nothing real gets silently dropped matters
    // more than filling gaps, so it's asked about before anything else.
    tailorQueue = [
      ...(data.omissions ?? []).map((text) => ({ kind: "omission", text })),
      ...(data.gaps ?? []).map((text) => ({ kind: "gap", text })),
    ];
    const total = tailorQueue.length;
    addChatMessage(
      "assistant",
      `First pass ready — estimated match ${Math.round(data.estimatedAtsScore)}%.` +
        (total
          ? ` I have ${total} thing${total > 1 ? "s" : ""} to check before we finalize.`
          : " Nothing to check, so we're ready to review."),
    );
    askNext();
  } catch (err) {
    addChatMessage("assistant", "Tailoring failed: " + err.message);
  }
}

function askNext() {
  if (queueIndex >= tailorQueue.length) {
    finalizeTailor();
    return;
  }
  const item = tailorQueue[queueIndex];
  if (item.kind === "omission") {
    addChatMessage(
      "assistant",
      `I was going to leave out "${item.text}" since it looked less relevant to this role — want me to keep it in, or is it fine to leave out?`,
    );
    chatAnswerBtn.textContent = "Keep it in";
    chatSkipBtn.textContent = "Leave it out";
  } else {
    addChatMessage(
      "assistant",
      `${item.text} seems to be missing from your CV. Have you done something related?`,
    );
    chatAnswerBtn.textContent = "Send";
    chatSkipBtn.textContent = "Skip";
  }
  showChatInput(true);
}

function handleAnswer(action, detail) {
  const item = tailorQueue[queueIndex];
  if (item.kind === "omission") {
    if (action === "keep") {
      addChatMessage("user", detail ? `Keep it in — ${detail}` : "Keep it in");
      tailorAnswers.push(
        `Keep this in the resume, do not omit it: ${item.text}${detail ? ` (${detail})` : ""}`,
      );
    } else {
      addChatMessage("user", "Leave it out");
      tailorAnswers.push(`Confirmed OK to omit: ${item.text}`);
    }
  } else if (action === "answer" && detail) {
    addChatMessage("user", detail);
    tailorAnswers.push(`${item.text}: ${detail}`);
  } else {
    addChatMessage("user", "(skipping this one)");
  }
  queueIndex += 1;
  chatAnswerInput.value = "";
  askNext();
}

chatAnswerBtn.addEventListener("click", () => {
  const item = tailorQueue[queueIndex];
  const value = chatAnswerInput.value.trim();
  if (item.kind === "gap") {
    if (!value) return;
    handleAnswer("answer", value);
  } else {
    handleAnswer("keep", value);
  }
});

chatAnswerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    chatAnswerBtn.click();
  }
});

chatSkipBtn.addEventListener("click", () => {
  const item = tailorQueue[queueIndex];
  handleAnswer(item.kind === "gap" ? "skip" : "omit");
});

async function finalizeTailor() {
  showChatInput(false);

  if (tailorAnswers.length > 0) {
    addChatMessage("assistant", "Thanks — folding that in and finalizing your resume…");
    try {
      const res = await fetch("/api/tailor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job: tailoringJob,
          additionalInfo: tailorAnswers.join("\n"),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        finalTailorResult = data;
      } else {
        addChatMessage(
          "assistant",
          data.error ?? "Finalizing failed, showing the first pass instead.",
        );
      }
    } catch (err) {
      addChatMessage(
        "assistant",
        "Finalizing failed, showing the first pass instead: " + err.message,
      );
    }
  }

  addChatMessage("assistant", "Done — see your tailored resume below.");
  showReview();
}

function showReview() {
  tailorChatEl.classList.add("hidden");
  tailorReviewEl.classList.remove("hidden");

  tailorScoreBadge.innerHTML = scoreBadgeHtml(
    "Estimated ATS score",
    finalTailorResult.estimatedAtsScore,
  );
  tailorChangesEl.innerHTML = finalTailorResult.changesSummary
    .map((c) => `<li>${escapeHtml(c)}</li>`)
    .join("");
  highlightChangesBtn.textContent = highlightOn ? "Show plain text" : "Highlight changes";
  renderTailoredView();
}

// Word-level LCS diff. Guards against pathologically large inputs, where the
// O(m*n) table would be too slow/memory-heavy for a browser tab.
function diffWords(oldText, newText) {
  const oldTokens = oldText.split(/(\s+)/);
  const newTokens = newText.split(/(\s+)/);
  const m = oldTokens.length;
  const n = newTokens.length;

  if (m * n > 4_000_000) {
    return [
      { type: "removed", text: oldText },
      { type: "added", text: newText },
    ];
  }

  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        oldTokens[i] === newTokens[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const parts = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldTokens[i] === newTokens[j]) {
      parts.push({ type: "same", text: oldTokens[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      parts.push({ type: "removed", text: oldTokens[i] });
      i += 1;
    } else {
      parts.push({ type: "added", text: newTokens[j] });
      j += 1;
    }
  }
  while (i < m) {
    parts.push({ type: "removed", text: oldTokens[i] });
    i += 1;
  }
  while (j < n) {
    parts.push({ type: "added", text: newTokens[j] });
    j += 1;
  }
  return parts;
}

function diffHtml(oldText, newText) {
  const parts = diffWords(oldText, newText);
  const beforeHtml = parts
    .filter((p) => p.type !== "added")
    .map((p) =>
      p.type === "removed"
        ? `<del class="diff-del">${escapeHtml(p.text)}</del>`
        : escapeHtml(p.text),
    )
    .join("");
  const afterHtml = parts
    .filter((p) => p.type !== "removed")
    .map((p) =>
      p.type === "added"
        ? `<ins class="diff-add">${escapeHtml(p.text)}</ins>`
        : escapeHtml(p.text),
    )
    .join("");
  return { beforeHtml, afterHtml };
}

// Highlights apply directly to the original-CV pane (left) and the tailored
// resume (right) instead of a separate before/after pair, so there's one
// full-width reading column on each side rather than four cramped ones.
function renderTailoredView() {
  if (highlightOn) {
    const { beforeHtml, afterHtml } = diffHtml(
      originalCvText,
      finalTailorResult.tailoredResume,
    );
    originalCvTextEl.innerHTML = beforeHtml;
    afterTextEl.innerHTML = afterHtml;
  } else {
    originalCvTextEl.textContent = originalCvText;
    afterTextEl.textContent = finalTailorResult.tailoredResume;
  }
}

highlightChangesBtn.addEventListener("click", () => {
  highlightOn = !highlightOn;
  highlightChangesBtn.textContent = highlightOn ? "Show plain text" : "Highlight changes";
  renderTailoredView();
});

// Feedback stays available after the initial interview finishes, so the
// candidate can keep iterating ("shorter summary", "emphasize Python", etc.)
// as many times as they want.
async function submitFeedback() {
  const value = feedbackInput.value.trim();
  if (!value) return;

  tailorAnswers.push(`Candidate feedback on the current draft: ${value}`);
  feedbackInput.value = "";
  feedbackBtn.disabled = true;
  feedbackStatusEl.textContent = "Applying your feedback…";

  try {
    const res = await fetch("/api/tailor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        job: tailoringJob,
        additionalInfo: tailorAnswers.join("\n"),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      feedbackStatusEl.textContent = data.error ?? "Couldn't apply that feedback.";
      return;
    }
    finalTailorResult = data;
    tailorScoreBadge.innerHTML = scoreBadgeHtml(
      "Estimated ATS score",
      data.estimatedAtsScore,
    );
    tailorChangesEl.innerHTML = data.changesSummary
      .map((c) => `<li>${escapeHtml(c)}</li>`)
      .join("");
    renderTailoredView();
    feedbackStatusEl.textContent = "Updated.";
  } catch (err) {
    feedbackStatusEl.textContent = "Couldn't apply that feedback: " + err.message;
  } finally {
    feedbackBtn.disabled = false;
  }
}

feedbackBtn.addEventListener("click", submitFeedback);
feedbackInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    submitFeedback();
  }
});

downloadPdfBtn.addEventListener("click", async () => {
  if (!finalTailorResult) return;
  const filename = `tailored-resume-${(tailoringJob.company_name || "job")
    .replace(/\s+/g, "-")
    .toLowerCase()}.pdf`;

  downloadPdfBtn.disabled = true;
  downloadPdfBtn.textContent = "Preparing…";
  try {
    const res = await fetch("/api/tailor/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: finalTailorResult.name,
        contactLine: finalTailorResult.contactLine,
        sections: finalTailorResult.sections,
        filename,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error ?? "Download failed.");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert("Couldn't download PDF: " + err.message);
  } finally {
    downloadPdfBtn.disabled = false;
    downloadPdfBtn.textContent = "Download PDF";
  }
});

if (tailoringJob) {
  init();
} else {
  document.querySelector(".modal-body").innerHTML =
    '<p class="hint">No job was passed to this window. Close it and click "Tailor resume" from a search result.</p>';
}
