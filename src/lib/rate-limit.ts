/**
 * Small fixed-window rate limiter for sensitive endpoints (payments, wallet
 * challenges, invite lookups, AI chat).
 *
 * LIMITATION: state is per server instance (in memory). On Vercel, concurrent
 * instances each keep their own counters, so this is best-effort abuse
 * protection, not a hard global quota. A shared store (e.g. Upstash Redis)
 * would be needed for strict limits.
 */
import { AppError } from "@/lib/errors";

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    throw new AppError("RATE_LIMITED", "Too many requests. Please wait a moment and try again.");
  }
}
