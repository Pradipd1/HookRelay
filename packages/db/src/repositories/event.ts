import { prisma } from '../client';
import type { Event, EventStatus, EventListQuery, PaginatedResponse, Attempt } from '@hookrelay/shared';

const toSharedEventStatus = (status: string): EventStatus => status.toLowerCase() as EventStatus;
const toPrismaEventStatus = (status: EventStatus): string => status.toUpperCase();

function toSharedAttempt(attempt: { status: string } & Record<string, unknown>): Attempt {
  return { ...attempt, status: attempt.status.toLowerCase() as Attempt['status'] } as Attempt;
}

function convertEvent(event: { status: string; attempts?: ({ status: string } & Record<string, unknown>)[] } & Record<string, unknown>): Event {
  const converted = { ...event, status: toSharedEventStatus(event.status) };
  if (converted.attempts) {
    converted.attempts = converted.attempts.map(toSharedAttempt);
  }
  return converted as Event;
}

function convertEventForStats(event: { status: string; attempts?: { durationMs: number }[] } & Record<string, unknown>): Event {
  const converted = { ...event, status: toSharedEventStatus(event.status) };
  if (converted.attempts) {
    converted.attempts = converted.attempts.map(a => ({ ...a, status: 'success' as Attempt['status'] }));
  }
  return converted as Event;
}

export async function createEvent(data: {
  endpointId: string;
  headers: Record<string, string>;
  body: string;
  idempotencyKey: string | null;
}): Promise<Event> {
  const event = await prisma.event.create({
    data: {
      endpointId: data.endpointId,
      headers: data.headers,
      body: data.body,
      idempotencyKey: data.idempotencyKey,
      status: 'PENDING',
      attemptCount: 0,
    },
  });
  return convertEvent(event);
}

export async function findEventById(id: string, userId: string): Promise<Event | null> {
  const event = await prisma.event.findFirst({
    where: {
      id,
      endpoint: { userId },
    },
    include: {
      attempts: {
        orderBy: { number: 'asc' },
      },
      endpoint: {
        select: {
          id: true,
          name: true,
          slug: true,
          destinationUrl: true,
          verifySignature: true,
        },
      },
    },
  });
  return event ? convertEvent(event) : null;
}

export async function findEventByIdempotencyKey(
  endpointId: string,
  idempotencyKey: string
): Promise<Event | null> {
  const event = await prisma.event.findFirst({
    where: {
      endpointId,
      idempotencyKey,
    },
  });
  return event ? convertEvent(event) : null;
}

export async function listEvents(
  userId: string,
  query: EventListQuery
): Promise<PaginatedResponse<Event>> {
  const { endpointId, status, page = 1, limit = 20 } = query;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {
    endpoint: { userId },
  };

  if (endpointId) where.endpointId = endpointId;
  if (status) where.status = toPrismaEventStatus(status);

  const [events, total] = await Promise.all([
    prisma.event.findMany({
      where,
      skip,
      take: limit,
      orderBy: { receivedAt: 'desc' },
      include: {
        endpoint: {
          select: { id: true, name: true, slug: true },
        },
        attempts: {
          orderBy: { number: 'asc' },
          take: 1,
        },
      },
    }),
    prisma.event.count({ where }),
  ]);

  return {
    data: events.map(convertEvent),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function updateEventStatus(
  id: string,
  status: EventStatus,
  attemptCount?: number,
  nextRetryAt?: Date | null
): Promise<Event | null> {
  const data: Record<string, unknown> = { status: toPrismaEventStatus(status) };
  if (attemptCount !== undefined) data.attemptCount = attemptCount;
  if (nextRetryAt !== undefined) data.nextRetryAt = nextRetryAt;

  const event = await prisma.event.update({
    where: { id },
    data,
  });
  return event ? convertEvent(event) : null;
}

export async function incrementAttemptCount(id: string): Promise<Event | null> {
  const event = await prisma.event.update({
    where: { id },
    data: {
      attemptCount: { increment: 1 },
    },
  });
  return event ? convertEvent(event) : null;
}

export async function getPendingEventsForRetry(limit = 100): Promise<Event[]> {
  const events = await prisma.event.findMany({
    where: {
      status: 'PENDING',
      nextRetryAt: { lte: new Date() },
      attemptCount: { lt: 6 },
    },
    take: limit,
    orderBy: { nextRetryAt: 'asc' },
    include: {
      endpoint: {
        select: {
          id: true,
          destinationUrl: true,
          secretEncrypted: true,
          verifySignature: true,
        },
      },
    },
  });
  return events.map(convertEvent);
}

export async function getStuckPendingEvents(olderThanMinutes = 10, limit = 100): Promise<Event[]> {
  const threshold = new Date(Date.now() - olderThanMinutes * 60 * 1000);
  const events = await prisma.event.findMany({
    where: {
      status: 'PENDING',
      nextRetryAt: { lte: threshold },
      attemptCount: { lt: 6 },
    },
    take: limit,
    orderBy: { nextRetryAt: 'asc' },
    include: {
      endpoint: {
        select: {
          id: true,
          destinationUrl: true,
          secretEncrypted: true,
          verifySignature: true,
        },
      },
    },
  });
  return events.map(convertEvent);
}

export async function countEventsByStatus(userId: string): Promise<Record<EventStatus, number>> {
  const counts = await prisma.event.groupBy({
    by: ['status'],
    where: { endpoint: { userId } },
    _count: { status: true },
  });

  const result: Record<EventStatus, number> = {
    pending: 0,
    delivered: 0,
    retrying: 0,
    dead: 0,
  };

  for (const count of counts) {
    const status = count.status.toLowerCase() as EventStatus;
    result[status] = count._count.status;
  }

  return result;
}

export async function getEventsForStats(
  userId: string,
  from: Date,
  to: Date
): Promise<Event[]> {
  const events = await prisma.event.findMany({
    where: {
      endpoint: { userId },
      receivedAt: { gte: from, lte: to },
    },
    include: {
      attempts: {
        where: { status: 'SUCCESS' },
        select: { durationMs: true },
        orderBy: { durationMs: 'asc' },
      },
    },
  });
  return events.map(convertEventForStats);
}