import { prisma } from '../client';
import type { Attempt, AttemptStatus } from '@hookrelay/shared';

const toSharedAttemptStatus = (status: string): AttemptStatus => status.toLowerCase() as AttemptStatus;
const toPrismaAttemptStatus = (status: AttemptStatus): 'SUCCESS' | 'FAILED' | 'TIMEOUT' => status.toUpperCase() as 'SUCCESS' | 'FAILED' | 'TIMEOUT';

export async function createAttempt(data: {
  eventId: string;
  number: number;
  status: AttemptStatus;
  statusCode: number | null;
  responseSnippet: string | null;
  error: string | null;
  durationMs: number;
}): Promise<Attempt> {
  const attempt = await prisma.attempt.create({
    data: {
      eventId: data.eventId,
      number: data.number,
      status: toPrismaAttemptStatus(data.status),
      statusCode: data.statusCode,
      responseSnippet: data.responseSnippet,
      error: data.error,
      durationMs: data.durationMs,
    },
  });
  return { ...attempt, status: toSharedAttemptStatus(attempt.status) } as Attempt;
}

export async function findAttemptsByEventId(eventId: string): Promise<Attempt[]> {
  const attempts = await prisma.attempt.findMany({
    where: { eventId },
    orderBy: { number: 'asc' },
  });
  return attempts.map((a: { status: string }) => ({ ...a, status: toSharedAttemptStatus(a.status) })) as Attempt[];
}

export async function getAttemptStats(userId: string, from: Date, to: Date) {
  const attempts = await prisma.attempt.findMany({
    where: {
      event: {
        endpoint: { userId },
        createdAt: { gte: from, lte: to },
      },
    },
    select: {
      status: true,
      durationMs: true,
      createdAt: true,
    },
  });

  return attempts.map((a: { status: string; durationMs: number; createdAt: Date }) => ({ ...a, status: toSharedAttemptStatus(a.status) }));
}