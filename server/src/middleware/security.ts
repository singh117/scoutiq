import type { NextFunction, Request, Response } from "express";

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
