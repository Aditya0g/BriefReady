import { NextRequest, NextResponse } from "next/server";

interface RateLimitBucket {
  timestamps: number[];
}

const DEFAULT_LIMIT = 12;
const DEFAULT_WINDOW_MS = 60_000;
const PRUNE_THRESHOLD = 500;

const globalForRateLimit = globalThis as unknown as {
  __briefReadyRateLimitBuckets?: Map<string, RateLimitBucket>;
};

function getBuckets(): Map<string, RateLimitBucket> {
  if (!globalForRateLimit.__briefReadyRateLimitBuckets) {
    globalForRateLimit.__briefReadyRateLimitBuckets = new Map();
  }
  return globalForRateLimit.__briefReadyRateLimitBuckets;
}

function getClientIp(request: NextRequest): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

function pruneStaleBuckets(buckets: Map<string, RateLimitBucket>, now: number, windowMs: number) {
  if (buckets.size <= PRUNE_THRESHOLD) return;
  for (const [key, bucket] of buckets.entries()) {
    const fresh = bucket.timestamps.filter((t) => now - t < windowMs);
    if (fresh.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = fresh;
    }
  }
}

export function getClientRateLimitKey(
  request: NextRequest,
  scope: string,
  userId?: string
): string {
  const ip = getClientIp(request);
  return userId ? `${scope}:${ip}:${userId}` : `${scope}:${ip}`;
}

export type RateLimitResult =
  | { allowed: true; remaining: number; resetAt: number }
  | { allowed: false; retryAfterSeconds: number; response: NextResponse };

/**
 * Lightweight zero-dependency sliding-window rate limiter compatible with
 * Vercel serverless functions (per-instance best-effort protection).
 */
export function checkRateLimit(
  request: NextRequest,
  opts: {
    scope: string;
    limit?: number;
    windowMs?: number;
    userId?: string;
  }
): RateLimitResult {
  const limit = opts.limit ?? DEFAULT_LIMIT;
  const windowMs = opts.windowMs ?? DEFAULT_WINDOW_MS;
  const now = Date.now();
  const buckets = getBuckets();

  pruneStaleBuckets(buckets, now, windowMs);

  const key = getClientRateLimitKey(request, opts.scope, opts.userId);
  const existing = buckets.get(key);
  const fresh = (existing?.timestamps ?? []).filter((t) => now - t < windowMs);

  if (fresh.length >= limit) {
    const oldest = fresh[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    buckets.set(key, { timestamps: fresh });
    return {
      allowed: false,
      retryAfterSeconds,
      response: NextResponse.json(
        {
          error: `Too many AI requests. Please wait ${retryAfterSeconds}s and try again.`,
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfterSeconds),
          },
        }
      ),
    };
  }

  fresh.push(now);
  buckets.set(key, { timestamps: fresh });

  return {
    allowed: true,
    remaining: Math.max(0, limit - fresh.length),
    resetAt: now + windowMs,
  };
}
