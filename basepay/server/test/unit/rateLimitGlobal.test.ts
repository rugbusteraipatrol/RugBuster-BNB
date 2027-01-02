import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rateLimitGlobal } from '../../src/api/middleware.js';
import { AppError } from '../../src/errors.js';

function call(handler: ReturnType<typeof rateLimitGlobal>, ip: string): unknown {
  let passed: unknown = 'not-called';
  const res = { setHeader: () => undefined } as unknown as Response;
  const next: NextFunction = (err?: unknown) => {
    passed = err ?? null;
  };
  handler({ ip } as Request, res, next);
  return passed;
}

describe('rateLimitGlobal', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts every caller together, whatever address they appear to come from', () => {
    const limiter = rateLimitGlobal(3, 60_000, 'RATE_LIMITED', 'busy');
    expect(call(limiter, '1.1.1.1')).toBeNull();
    expect(call(limiter, '2.2.2.2')).toBeNull();
    expect(call(limiter, '3.3.3.3')).toBeNull();

    const refused = call(limiter, '4.4.4.4');
    expect(refused).toBeInstanceOf(AppError);
    expect((refused as AppError).statusCode).toBe(429);
  });

  it('opens again once the window has passed', () => {
    vi.useFakeTimers();
    const limiter = rateLimitGlobal(1, 60_000, 'RATE_LIMITED', 'busy');
    expect(call(limiter, '1.1.1.1')).toBeNull();
    expect(call(limiter, '1.1.1.1')).toBeInstanceOf(AppError);

    vi.advanceTimersByTime(60_001);
    expect(call(limiter, '1.1.1.1')).toBeNull();
  });
});
