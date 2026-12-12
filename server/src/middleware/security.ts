import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";

/** Apply baseline HTTP security headers without external dependencies. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
}

/** Log incoming requests while redacting sensitive headers and never logging bodies. */
export function redactedRequestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    if (process.env.NODE_ENV !== "test") {
      console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms)`);
    }
  });
  next();
}

const _hits = new Map<string, number[]>();
const MAX_TRACKED_IPS = 2000;

/** Simple bounded in-memory sliding-window rate limiter for expensive POST endpoints. */
export function createRateLimiter(maxRequests = 30, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.NODE_ENV === "test") {
      next();
      return;
    }
    const now = Date.now();
    if (_hits.size > MAX_TRACKED_IPS) {
      for (const [k, timestamps] of _hits.entries()) {
        if (timestamps.every((ts) => now - ts >= windowMs)) {
          _hits.delete(k);
        }
      }
    }
    const key = req.ip || "unknown";
    const recent = (_hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: "Too many requests. Please wait a moment before retrying." });
      return;
    }
    recent.push(now);
    _hits.set(key, recent);
    next();
  };
}

const UID_COOKIE = "scoutiq_uid";

function signUid(uid: string): string {
  const secret = env.internalServiceSecret || "scoutiq-local-session-key";
  return crypto.createHmac("sha256", secret).update(uid).digest("hex");
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

/**
 * Derive a server-verified user ID from a signed HttpOnly cookie.
 * Clients cannot spoof or switch another user's memory namespace via query/body params.
 */
export function resolveServerUserId(req: Request, res: Response): string {
  const raw = parseCookies(req.headers.cookie)[UID_COOKIE];
  if (raw) {
    const dot = raw.indexOf(".");
    if (dot > 0) {
      const uid = raw.slice(0, dot);
      const sig = raw.slice(dot + 1);
      const expected = signUid(uid);
      if (sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
        return uid;
      }
    }
  }
  const freshUid = crypto.randomUUID();
  const signed = `${freshUid}.${signUid(freshUid)}`;
  res.cookie(UID_COOKIE, signed, {
    httpOnly: true,
    sameSite: env.nodeEnv === "production" ? "none" : "lax",
    secure: env.nodeEnv === "production",
    maxAge: 90 * 24 * 60 * 60 * 1000,
    path: "/",
  });
  return freshUid;
}
