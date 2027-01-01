import type { NextRequest } from 'next/server';

const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_BUCKETS = 10_000;
let lastPrunedAt = 0;

function pruneExpiredBuckets(now: number) {
  if (now - lastPrunedAt < 60_000 && buckets.size < MAX_BUCKETS) return;
  lastPrunedAt = now;
  for (const [k, v] of buckets) {
    if (now >= v.resetAt) buckets.delete(k);
  }
  if (buckets.size >= MAX_BUCKETS) {
    const excess = buckets.size - Math.floor(MAX_BUCKETS * 0.8);
    let removed = 0;
    for (const k of buckets.keys()) {
      buckets.delete(k);
      if (++removed >= excess) break;
    }
  }
}

/**
 * Bounded in-process per-IP rate limiter for API routes (single-replica deployment).
 * Swap for Redis / Upstash when scaling across multiple stateless replicas.
 */
export function checkApiRateLimit(
  req: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  pruneExpiredBuckets(now);

  // Use the rightmost XFF hop appended by the trusted reverse proxy when present
  const xffParts = (req.headers.get('x-forwarded-for') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const ip =
    req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    xffParts[xffParts.length - 1] ||
    'unknown';

  const key = `${bucket}:${ip}`;
  const cur = buckets.get(key);
  if (!cur || now >= cur.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= maxRequests) return false;
  cur.count += 1;
  return true;
}
