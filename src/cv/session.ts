import type { Request, Response } from "express";
import { randomUUID } from "node:crypto";

const COOKIE_NAME = "cv_session";
const TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const SWEEP_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

export interface StoredCv {
  text: string;
  filename: string;
  updatedAt: number;
}

const store = new Map<string, StoredCv>();

setInterval(() => {
  const cutoff = Date.now() - TTL_MS;
  for (const [id, cv] of store) {
    if (cv.updatedAt < cutoff) store.delete(id);
  }
}, SWEEP_INTERVAL_MS).unref();

export function getOrCreateSessionId(req: Request, res: Response): string {
  const existing = req.cookies?.[COOKIE_NAME] as string | undefined;
  if (existing) return existing;

  const id = randomUUID();
  res.cookie(COOKIE_NAME, id, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: TTL_MS,
  });
  return id;
}

export function setCv(sessionId: string, cv: Omit<StoredCv, "updatedAt">): void {
  store.set(sessionId, { ...cv, updatedAt: Date.now() });
}

export function getCv(sessionId: string): StoredCv | undefined {
  return store.get(sessionId);
}
