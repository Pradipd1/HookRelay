import rateLimit from 'express-rate-limit';
import { ApiError } from './errorHandler';

const isDev = process.env.NODE_ENV !== 'production';

export const loginRateLimiter = rateLimit({
  windowMs: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || '900000', 10),
  max: isDev ? 100 : parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '5', 10),
  message: { code: 'RATE_LIMITED', message: 'Too many login attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip || 'unknown',
  handler: (req, res, next) => {
    next(ApiError.tooManyRequests('Too many login attempts, please try again later'));
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { code: 'RATE_LIMITED', message: 'Too many requests' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Cache rate limiters per endpoint to avoid creating new instances per request
const endpointRateLimiterCache = new Map<string, ReturnType<typeof rateLimit>>();

export function createEndpointRateLimiter(endpointId: string, max: number, windowMs: number) {
  const cacheKey = `${endpointId}:${max}:${windowMs}`;

  if (endpointRateLimiterCache.has(cacheKey)) {
    return endpointRateLimiterCache.get(cacheKey)!;
  }

  const limiter = rateLimit({
    windowMs,
    max,
    message: { code: 'RATE_LIMITED', message: 'Rate limit exceeded for this endpoint' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.ip || 'unknown',
  });

  endpointRateLimiterCache.set(cacheKey, limiter);
  return limiter;
}