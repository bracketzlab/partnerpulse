import { prisma } from "@/lib/prisma";
import { tooManyRequests } from "@/lib/errors";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
}

/**
 * Fixed-window, database-backed rate limiter. Safe across multiple app instances.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const windowStartMs = Math.floor(now / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs);
  const expiresAt = new Date(windowStartMs + windowMs);
  const retryAfterSeconds = Math.max(1, Math.ceil((windowStartMs + windowMs - now) / 1000));

  const record = await prisma.rateLimitCounter.upsert({
    where: { key_windowStart: { key, windowStart } },
    create: { key, windowStart, count: 1, expiresAt },
    update: { count: { increment: 1 } },
    select: { count: true },
  });

  // Opportunistic cleanup of expired windows (approx. 2% of calls).
  if (Math.random() < 0.02) {
    prisma.rateLimitCounter
      .deleteMany({ where: { expiresAt: { lt: new Date(now - 60_000) } } })
      .catch(() => undefined);
  }

  return {
    allowed: record.count <= limit,
    remaining: Math.max(0, limit - record.count),
    limit,
    retryAfterSeconds,
  };
}

export async function enforceRateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
  const result = await checkRateLimit(key, limit, windowSeconds);
  if (!result.allowed) {
    throw tooManyRequests("Too many requests. Please wait a moment and try again.", result.retryAfterSeconds);
  }
}

export async function enforceUserRateLimit(
  userId: string,
  action: string,
  limit: number,
  windowSeconds: number,
) {
  return enforceRateLimit(`user:${userId}:${action}`, limit, windowSeconds);
}
