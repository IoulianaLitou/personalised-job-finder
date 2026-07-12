import { createHash } from "node:crypto";
import type { RankingItem } from "./ranking.js";

const TTL_MS = 2 * 60 * 60 * 1000; // 2 hours, matches CV session TTL
const SWEEP_INTERVAL_MS = 15 * 60 * 1000;

interface CacheEntry {
  ranking: RankingItem;
  updatedAt: number;
}

const store = new Map<string, CacheEntry>();

setInterval(() => {
  const cutoff = Date.now() - TTL_MS;
  for (const [key, entry] of store) {
    if (entry.updatedAt < cutoff) store.delete(key);
  }
}, SWEEP_INTERVAL_MS).unref();

export function hashCvText(cvText: string | undefined): string {
  return cvText
    ? createHash("sha256").update(cvText).digest("hex").slice(0, 16)
    : "no-cv";
}

// A job's URL — not its title or per-platform id — is the stable identity of
// a specific posting across searches and across job-board platforms.
function cacheKey(
  sessionId: string,
  jobUrl: string,
  cvHash: string,
  targetTitleKey: string,
): string {
  return `${sessionId}:${jobUrl}:${cvHash}:${targetTitleKey}`;
}

export function getCachedRanking(
  sessionId: string,
  jobUrl: string,
  cvHash: string,
  targetTitleKey: string,
): RankingItem | undefined {
  return store.get(cacheKey(sessionId, jobUrl, cvHash, targetTitleKey))?.ranking;
}

export function setCachedRanking(
  sessionId: string,
  cvHash: string,
  targetTitleKey: string,
  ranking: RankingItem,
): void {
  store.set(cacheKey(sessionId, ranking.jobUrl, cvHash, targetTitleKey), {
    ranking,
    updatedAt: Date.now(),
  });
}
