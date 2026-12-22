import { prisma } from '../client';
import type { Attempt, AttemptStatus } from '@hookrelay/shared';

export async function createAttempt(data: {
  eventId: string;
  number: number;
  status: AttemptStatus;
  statusCode: number | null;
  responseSnippet: string | null;
  error: string | null;
  durationMs: number;
}): Promise<Attempt> {
  return prisma.attempt.create({
    data: {
      eventId: data.eventId,
      number: data.number,
      status: data.status,
      statusCode: data.statusCode,
      responseSnippet: data.responseSnippet,
      error: data.error,
      durationMs: data.durationMs,
    },
  });
}

export async function findAttemptsByEventId(eventId: string): Promise<Attempt[]> {
  return prisma.attempt.findMany({
    where: { eventId },
    orderBy: { number: 'asc' },
  });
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

  return attempts;
}