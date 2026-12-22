import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { ApiError } from './errorHandler';
import { findRefreshToken, revokeRefreshToken } from '@hookrelay/db';

export interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    email: string;
    role: string;
  };
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Missing or invalid authorization header'));
  }

  const token = authHeader.slice(7);
  const payload = verifyAccessToken(token);

  if (!payload) {
    return next(ApiError.unauthorized('Invalid or expired access token'));
  }

  req.user = {
    id: payload.sub,
    email: payload.email,
    role: payload.role,
  };

  next();
}

export function optionalAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.slice(7);
  const payload = verifyAccessToken(token);

  if (payload) {
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };
  }

  next();
}

export async function refreshTokenMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const refreshToken = req.cookies?.refreshToken;

  if (!refreshToken) {
    return next(ApiError.unauthorized('Missing refresh token'));
  }

  const payload = verifyRefreshToken(refreshToken);
  if (!payload) {
    return next(ApiError.unauthorized('Invalid refresh token'));
  }

  const storedToken = await findRefreshToken(refreshToken);
  if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
    return next(ApiError.unauthorized('Refresh token revoked or expired'));
  }

  req.user = {
    id: payload.sub,
    email: payload.email,
    role: payload.role,
  };
  req.refreshToken = refreshToken;
  req.refreshTokenPayload = payload;

  next();
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
      };
      refreshToken?: string;
      refreshTokenPayload?: {
        sub: string;
        email: string;
        role: string;
        jti: string;
      };
      id?: string;
    }
  }
}

import { verifyRefreshToken } from '../utils/jwt';