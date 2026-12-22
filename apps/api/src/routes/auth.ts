import { Router, Response } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { v4 as uuidv4 } from 'uuid';

import { validateBody } from '../middleware/validate';
import { authMiddleware, refreshTokenMiddleware, AuthenticatedRequest } from '../middleware/auth';
import { getCsrfToken } from '../middleware/csrf';
import { generateAccessToken, generateRefreshToken, getTokenExpiry, verifyRefreshToken } from '../utils/jwt';
import { ApiError } from '../middleware/errorHandler';
import {
  createUser,
  findUserByEmail,
  verifyPassword,
  createRefreshToken,
  findRefreshToken,
  revokeRefreshToken,
  revokeAllUserRefreshTokens,
} from '@hookrelay/db';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/register', validateBody(registerSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { email, password } = req.body;

    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return next(ApiError.conflict('Email already registered'));
    }

    const user = await createUser({ email, password });

    const accessToken = generateAccessToken({ sub: user.id, email: user.email, role: user.role });
    const refreshToken = generateRefreshToken({ sub: user.id, email: user.email, role: user.role });
    const refreshExpiry = getTokenExpiry(refreshToken)!;

    await createRefreshToken(user.id, refreshToken, refreshExpiry);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({
      user,
      accessToken,
      csrfToken: getCsrfToken(req),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/login', validateBody(loginSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { email, password } = req.body;

    const user = await findUserByEmail(email);
    if (!user) {
      return next(ApiError.unauthorized('Invalid credentials'));
    }

    const valid = await verifyPassword(user, password);
    if (!valid) {
      return next(ApiError.unauthorized('Invalid credentials'));
    }

    const accessToken = generateAccessToken({ sub: user.id, email: user.email, role: user.role });
    const refreshToken = generateRefreshToken({ sub: user.id, email: user.email, role: user.role });
    const refreshExpiry = getTokenExpiry(refreshToken)!;

    await createRefreshToken(user.id, refreshToken, refreshExpiry);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const { passwordHash: _, ...publicUser } = user;
    res.json({
      user: publicUser,
      accessToken,
      csrfToken: getCsrfToken(req),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/refresh', refreshTokenMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { refreshToken, refreshTokenPayload, user } = req;

    await revokeRefreshToken(refreshToken!);

    const newAccessToken = generateAccessToken({ sub: user!.id, email: user!.email, role: user!.role });
    const newRefreshToken = generateRefreshToken({ sub: user!.id, email: user!.email, role: user!.role });
    const refreshExpiry = getTokenExpiry(newRefreshToken)!;

    await createRefreshToken(user!.id, newRefreshToken, refreshExpiry);

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken: newAccessToken,
      csrfToken: getCsrfToken(req),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', refreshTokenMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { refreshToken, user } = req;

    if (refreshToken) {
      await revokeRefreshToken(refreshToken);
    }

    if (user) {
      await revokeAllUserRefreshTokens(user.id);
    }

    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
    });

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
});

router.get('/me', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const user = await findUserByEmail(req.user!.email);
    if (!user) {
      return next(ApiError.notFound('User not found'));
    }

    const { passwordHash: _, ...publicUser } = user;
    res.json({ user: publicUser });
  } catch (error) {
    next(error);
  }
});

router.get('/csrf', (req: AuthenticatedRequest, res: Response) => {
  res.json({ csrfToken: getCsrfToken(req) });
});

export { router as authRoutes };