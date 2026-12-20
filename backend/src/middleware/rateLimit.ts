interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Lightweight in-memory sliding-window limiter for local/single-container execution.
 * Production AWS API Gateway uses native Usage Plans / AWS WAF rate-based rules (documented in ARCHITECTURE_SCALE.md).
 */
export function checkRateLimit(key: string, maxRequests = 120, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxRequests;
}
