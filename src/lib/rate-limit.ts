import type { NextRequest } from 'next/server';

const buckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Simple in-process per-IP rate limiter for API routes.
 * Swap for Redis / Upstash when scaling horizontally.
 */
export function checkApiRateLimit(
  req: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    'unknown';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const cur = buckets.get(key);
  if (!cur || now >= cur.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= maxRequests) return false;
  cur.count += 1;
  return true;
}
