// In-memory fixed-window rate limiter, keyed by client IP.
//
// State lives in a closure so a single limiter instance can be shared across
// requests within one isolate. `now` is injectable for deterministic tests.
// v1 caveat (documented): per-isolate memory resets on redeploy/cold start.

import { DEFAULT_RATE_LIMIT_PER_MIN } from './types';

export interface RateLimiter {
  check(ip: string): boolean;
}

const WINDOW_MS = 60_000;

export function createRateLimiter(options?: {
  limitPerMin?: number;
  now?: () => number;
}): RateLimiter {
  const limit = options?.limitPerMin ?? DEFAULT_RATE_LIMIT_PER_MIN;
  const now = options?.now ?? Date.now;
  const windows = new Map<string, { count: number; windowStart: number }>();

  return {
    check(ip: string): boolean {
      const t = now();
      const window = windows.get(ip);
      if (!window || t - window.windowStart >= WINDOW_MS) {
        windows.set(ip, { count: 1, windowStart: t });
        return true;
      }
      if (window.count >= limit) {
        return false;
      }
      window.count += 1;
      return true;
    },
  };
}

/** Best-effort client IP extraction (Cloudflare header first, then XFF). */
export function extractClientIp(request: Request): string {
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf) return cf;
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) {
    const first = forwarded.split(',')[0];
    if (first) return first.trim();
  }
  return 'unknown';
}
