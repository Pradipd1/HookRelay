import { Request, Response, NextFunction } from 'express';
import csrf from 'csurf';
import { ApiError } from './errorHandler';

const csrfProtection = csrf({
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    key: 'csrf-token',
  },
});

export function csrfTokenMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.path === '/health' || req.path.startsWith('/in/')) {
    return next();
  }
  csrfProtection(req as any, res as any, next);
}

export function csrfMiddleware(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  if (req.path.startsWith('/in/')) {
    return next();
  }
  csrfProtection(req as any, res as any, next);
}

export function getCsrfToken(req: Request): string {
  return (req as any).csrfToken?.() || '';
}