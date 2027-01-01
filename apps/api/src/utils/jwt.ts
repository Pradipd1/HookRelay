import jwt, { SignOptions, JwtPayload } from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import type { TokenPayload, AccessTokenPayload, RefreshTokenPayload } from '@hookrelay/shared';

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET!;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;
const ACCESS_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';
const REFRESH_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '7d';

if (!ACCESS_SECRET || !REFRESH_SECRET) {
  throw new Error('JWT secrets must be set');
}

const baseOptions: SignOptions = {
  algorithm: 'HS256',
};

export function generateAccessToken(payload: Omit<AccessTokenPayload, 'type' | 'jti'>): string {
  return jwt.sign(
    { ...payload, type: 'access', jti: uuidv4() },
    ACCESS_SECRET,
    { ...baseOptions, expiresIn: ACCESS_EXPIRY } as SignOptions
  );
}

export function generateRefreshToken(payload: Omit<RefreshTokenPayload, 'type' | 'jti'>): string {
  return jwt.sign(
    { ...payload, type: 'refresh', jti: uuidv4() },
    REFRESH_SECRET,
    { ...baseOptions, expiresIn: REFRESH_EXPIRY } as SignOptions
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    return jwt.verify(token, ACCESS_SECRET) as AccessTokenPayload;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload | null {
  try {
    return jwt.verify(token, REFRESH_SECRET) as RefreshTokenPayload;
  } catch {
    return null;
  }
}

export function decodeToken(token: string): TokenPayload | null {
  try {
    return jwt.decode(token) as TokenPayload;
  } catch {
    return null;
  }
}

export function getTokenExpiry(token: string): Date | null {
  const decoded = decodeToken(token);
  if (!decoded || !('exp' in decoded) || typeof decoded.exp !== 'number') return null;
  return new Date(decoded.exp * 1000);
}

// Extend JwtPayload to include our custom fields
declare module 'jsonwebtoken' {
  interface JwtPayload {
    type?: 'access' | 'refresh';
    role?: string;
    sub?: string;
    email?: string;
    jti?: string;
    exp?: number;
  }
}