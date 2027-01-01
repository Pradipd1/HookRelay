import { Request, Response, NextFunction } from 'express';
import csrf from 'csurf';
import { ApiError } from './errorHandler';

// Disable CSRF in test environment
const isTestEnv = process.env.NODE_ENV === 'test';
// Use lax in development (cross-origin: 3000 -> 4000), strict in production
const isDev = process.env.NODE_ENV !== 'production';

const csrfProtection = isTestEnv
  ? (req: Request, res: Response, next: NextFunction) => next()
  : csrf({
      cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: isDev ? 'lax' : 'strict',
        key: 'csrf-token',
      },
    });

export function csrfTokenMiddleware(req: Request, res: Response, next: NextFunction) {
  // Skip CSRF for: health, ingest, auth routes, and all API routes (they use Bearer token auth)
  if (req.path === '/health' || req.path.startsWith('/in/') || req.path.startsWith('/api/')) {
    return next();
  }
  csrfProtection(req as any, res as any, next);
}

export function csrfMiddleware(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  // Skip CSRF for ingest and all API routes (they use Bearer token auth)
  if (req.path.startsWith('/in/') || req.path.startsWith('/api/') || req.originalUrl.startsWith('/api/')) {
    return next();
  }
  csrfProtection(req as any, res as any, next);
}

export function getCsrfToken(req: Request): string {
  return (req as any).csrfToken?.() || '';
}