import axios, { AxiosError } from 'axios';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '@hookrelay/db';
import { decrypt } from '@hookrelay/db';
import { enqueueDeliveryWithDelay } from '../../api/src/services/delivery';
import { io } from '../../api/src/index';

const RETRY_DELAYS = [10_000, 60_000, 300_000, 1_800_000, 7_200_000];
const MAX_ATTEMPTS = 6;
const TIMEOUT_MS = 10_000;

const PRIVATE_IP_RANGES = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
  /^::1$/,
  /^fe80::/,
  /^fc00:/,
  /^fd00:/,
];

const METADATA_IPS = [
  '169.254.169.254',
  'fd00:ec2::254',
];

function isPrivateOrReservedIP(ip: string): boolean {
  if (METADATA_IPS.includes(ip)) return true;
  return PRIVATE_IP_RANGES.some((range) => range.test(ip));
}

async function resolveHostname(hostname: string): Promise<string[]> {
  const dns = await import('dns/promises');
  try {
    const addresses = await dns.resolve4(hostname);
    return addresses;
  } catch {
    return [];
  }
}

async function validateDestination(url: string): Promise<string> {
  const parsed = new URL(url);
  const hostname = parsed.hostname;

  const ips = await resolveHostname(hostname);

  for (const ip of ips) {
    if (isPrivateOrReservedIP(ip)) {
      throw new Error(`Destination resolves to private/reserved IP: ${ip}`);
    }
  }

  if (ips.length === 0) {
    throw new Error('Could not resolve destination hostname');
  }

  return ips[0];
}

function generateSignature(secret: string, payload: string, eventId: string): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const signedPayload = `${timestamp}.${eventId}.${payload}`;
  return crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
}

export async function processDelivery(eventId: string, replay = false): Promise<void> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      endpoint: {
        select: {
          id: true,
          destinationUrl: true,
          secretEncrypted: true,
          verifySignature: true,
          userId: true,
        },
      },
    },
  });

  if (!event) {
    console.error(`Event ${eventId} not found`);
    return;
  }

  if (event.status === 'DELIVERED' && !replay) {
    return;
  }

  if (event.attemptCount >= MAX_ATTEMPTS && !replay) {
    await markDead(event);
    return;
  }

  const attemptNumber = replay ? 1 : event.attemptCount + 1;
  const startTime = Date.now();

  let statusCode: number | null = null;
  let responseSnippet: string | null = null;
  let error: string | null = null;
  let attemptStatus: 'SUCCESS' | 'FAILED' | 'TIMEOUT' = 'FAILED';

  try {
    const validatedIp = await validateDestination(event.endpoint.destinationUrl);
    const secret = decrypt(event.endpoint.secretEncrypted);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'HookRelay/1.0',
      'X-HookRelay-Event-ID': event.id,
      'X-HookRelay-Attempt': String(attemptNumber),
      'X-HookRelay-Timestamp': String(Math.floor(Date.now() / 1000)),
    };

    if (event.endpoint.verifySignature) {
      headers['X-HookRelay-Signature'] = generateSignature(secret, event.body, event.id);
    }

    for (const [key, value] of Object.entries(event.headers)) {
      if (key.toLowerCase().startsWith('x-hookrelay-')) continue;
      headers[key] = value;
    }

    const response = await axios.post(event.endpoint.destinationUrl, event.body, {
      headers,
      timeout: TIMEOUT_MS,
      maxRedirects: 0,
      validateStatus: () => true,
      httpAgent: new (await import('http')).Agent({ keepAlive: false }),
      httpsAgent: new (await import('https')).Agent({
        keepAlive: false,
        checkServerIdentity: () => undefined,
      }),
    });

    statusCode = response.status;
    responseSnippet = JSON.stringify(response.data).slice(0, 1000);

    if (statusCode >= 200 && statusCode < 300) {
      attemptStatus = 'SUCCESS';
      await markDelivered(event, attemptNumber, statusCode, responseSnippet, Date.now() - startTime);

      io.to(`user:${event.endpoint.userId}`).emit('event:updated', {
        id: event.id,
        status: 'DELIVERED',
        attemptCount: attemptNumber,
      });

      return;
    } else {
      error = `HTTP ${statusCode}`;
    }
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const axiosError = err as AxiosError;
      if (axiosError.code === 'ECONNABORTED' || axiosError.message.includes('timeout')) {
        attemptStatus = 'TIMEOUT';
        error = 'Request timeout';
      } else if (axiosError.response) {
        statusCode = axiosError.response.status;
        responseSnippet = JSON.stringify(axiosError.response.data).slice(0, 1000);
        error = `HTTP ${statusCode}`;
      } else {
        error = axiosError.message;
      }
    } else {
      error = err instanceof Error ? err.message : 'Unknown error';
    }
  }

  const durationMs = Date.now() - startTime;

  await prisma.attempt.create({
    data: {
      eventId: event.id,
      number: attemptNumber,
      status: attemptStatus,
      statusCode,
      responseSnippet,
      error,
      durationMs,
    },
  });

  if (replay) {
    await prisma.event.update({
      where: { id: event.id },
      data: { attemptCount: attemptNumber },
    });
  } else {
    await prisma.event.update({
      where: { id: event.id },
      data: { attemptCount: { increment: 1 } },
    });
  }

  const updatedEvent = await prisma.event.findUnique({ where: { id: event.id } });
  if (!updatedEvent) return;

  if (attemptNumber >= MAX_ATTEMPTS) {
    await markDead(updatedEvent);
    return;
  }

  const delayIndex = Math.min(attemptNumber - 1, RETRY_DELAYS.length - 1);
  const baseDelay = RETRY_DELAYS[delayIndex];
  const jitter = Math.random() * 0.1 * baseDelay;
  const delay = Math.floor(baseDelay + jitter);

  await prisma.event.update({
    where: { id: event.id },
    data: {
      status: 'RETRYING',
      nextRetryAt: new Date(Date.now() + delay),
    },
  });

  await enqueueDeliveryWithDelay(event.id, delay);

  io.to(`user:${event.endpoint.userId}`).emit('event:updated', {
    id: event.id,
    status: 'RETRYING',
    attemptCount: attemptNumber,
    nextRetryAt: new Date(Date.now() + delay),
  });

  io.to(`user:${event.endpoint.userId}`).emit('attempt:created', {
    eventId: event.id,
    number: attemptNumber,
    status: attemptStatus,
    statusCode,
    error,
    durationMs,
  });
}

async function markDelivered(
  event: any,
  attemptNumber: number,
  statusCode: number,
  responseSnippet: string | null,
  durationMs: number
): Promise<void> {
  await prisma.$transaction([
    prisma.attempt.create({
      data: {
        eventId: event.id,
        number: attemptNumber,
        status: 'SUCCESS',
        statusCode,
        responseSnippet,
        error: null,
        durationMs,
      },
    }),
    prisma.event.update({
      where: { id: event.id },
      data: {
        status: 'DELIVERED',
        attemptCount: attemptNumber,
        nextRetryAt: null,
      },
    }),
  ]);
}

async function markDead(event: any): Promise<void> {
  await prisma.event.update({
    where: { id: event.id },
    data: { status: 'DEAD', nextRetryAt: null },
  });

  io.to(`user:${event.endpoint.userId}`).emit('event:updated', {
    id: event.id,
    status: 'DEAD',
  });
}