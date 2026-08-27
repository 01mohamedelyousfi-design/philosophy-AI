import { describe, expect, it } from 'vitest';

import { createRateLimiter, extractClientIp } from '../../functions/api/_lib/rate-limit';

describe('createRateLimiter', () => {
  it('allows up to the limit within a window', () => {
    let now = 0;
    const limiter = createRateLimiter({ limitPerMin: 3, now: () => now });

    expect(limiter.check('1.2.3.4')).toBe(true);
    expect(limiter.check('1.2.3.4')).toBe(true);
    expect(limiter.check('1.2.3.4')).toBe(true);
    expect(limiter.check('1.2.3.4')).toBe(false);
  });

  it('tracks each IP independently', () => {
    let now = 0;
    const limiter = createRateLimiter({ limitPerMin: 1, now: () => now });

    expect(limiter.check('1.1.1.1')).toBe(true);
    expect(limiter.check('2.2.2.2')).toBe(true);
    expect(limiter.check('1.1.1.1')).toBe(false);
  });

  it('resets the window after 60 seconds', () => {
    let now = 0;
    const limiter = createRateLimiter({ limitPerMin: 1, now: () => now });

    expect(limiter.check('9.9.9.9')).toBe(true);
    expect(limiter.check('9.9.9.9')).toBe(false);

    now = 60_000;
    expect(limiter.check('9.9.9.9')).toBe(true);
  });

  it('resets the window when a new window starts', () => {
    let now = 0;
    const limiter = createRateLimiter({ limitPerMin: 1, now: () => now });

    expect(limiter.check('5.5.5.5')).toBe(true);
    now = 59_999;
    expect(limiter.check('5.5.5.5')).toBe(false);
    now = 60_000;
    expect(limiter.check('5.5.5.5')).toBe(true);
  });

  it('uses the default limit of 20 when not provided', () => {
    let now = 0;
    const limiter = createRateLimiter({ now: () => now });
    for (let i = 0; i < 20; i += 1) {
      expect(limiter.check('6.6.6.6')).toBe(true);
    }
    expect(limiter.check('6.6.6.6')).toBe(false);
  });
});

describe('extractClientIp', () => {
  it('prefers CF-Connecting-IP', () => {
    const request = new Request('http://localhost/api/chat', {
      headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-Forwarded-For': '10.0.0.1' },
    });
    expect(extractClientIp(request)).toBe('203.0.113.7');
  });

  it('falls back to the first X-Forwarded-For entry', () => {
    const request = new Request('http://localhost/api/chat', {
      headers: { 'X-Forwarded-For': '10.0.0.1, 10.0.0.2' },
    });
    expect(extractClientIp(request)).toBe('10.0.0.1');
  });

  it('returns "unknown" with no headers', () => {
    const request = new Request('http://localhost/api/chat');
    expect(extractClientIp(request)).toBe('unknown');
  });
});
