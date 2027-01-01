import { prisma } from '../client';
import { encrypt, decrypt } from '../encryption';
import type { User, UserPublic, RegisterInput, LoginInput, RefreshTokenPayload, UserRole } from '@hookrelay/shared';
import argon2 from 'argon2';

const toSharedRole = (role: string): UserRole => role.toLowerCase() as UserRole;

function convertUser<T extends { role: string }>(user: T): T {
  return { ...user, role: toSharedRole(user.role) } as T;
}

export async function createUser(input: RegisterInput): Promise<UserPublic> {
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const user = await prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      passwordHash,
    },
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return convertUser(user) as unknown as UserPublic;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
  });
  return user ? convertUser(user) as unknown as User : null;
}

export async function findUserById(id: string): Promise<UserPublic | null> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return user ? convertUser(user) as unknown as UserPublic : null;
}

export async function verifyPassword(user: User, password: string): Promise<boolean> {
  return argon2.verify(user.passwordHash, password);
}

export async function createRefreshToken(
  userId: string,
  tokenHash: string,
  expiresAt: Date
): Promise<void> {
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });
}

export async function findRefreshToken(tokenHash: string) {
  return prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
}

export async function revokeRefreshToken(tokenHash: string): Promise<void> {
  await prisma.refreshToken.update({
    where: { tokenHash },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserRefreshTokens(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function deleteExpiredRefreshTokens(): Promise<number> {
  const result = await prisma.refreshToken.deleteMany({
    where: {
      expiresAt: { lt: new Date() },
    },
  });
  return result.count;
}