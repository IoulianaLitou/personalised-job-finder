function scoreBadgeHtml(label, score) {
  if (score === null || score === undefined) return "";
  const cls = score >= 80 ? "score-high" : score >= 50 ? "score-mid" : "score-low";
  return `<span class="badge ${cls}">${label}: ${Math.round(score)}%</span>`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Only allow http(s) URLs into href attributes — blocks javascript:/data:
// URIs a malicious job listing could otherwise smuggle in as absolute_url.
function safeHref(url) {
  return /^https?:\/\//i.test(url ?? "") ? escapeHtml(url) : "#";
}
