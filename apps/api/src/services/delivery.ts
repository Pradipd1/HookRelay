import { Queue } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';
import IORedis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const redisConnection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  retryStrategy: (times) => Math.min(times * 50, 2000),
});

redisConnection.on('error', (err: Error) => console.error('Redis connection error:', err));

const deliveryQueue = new Queue('delivery', {
  connection: redisConnection,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 1,
  },
});

export async function enqueueDelivery(eventId: string): Promise<void> {
  await deliveryQueue.add('deliver', { eventId }, {
    jobId: `deliver-${eventId}`,
  });
}

export async function enqueueDeliveryWithDelay(eventId: string, delayMs: number): Promise<void> {
  await deliveryQueue.add('deliver', { eventId }, {
    jobId: `deliver-${eventId}-${uuidv4()}`,
    delay: delayMs,
  });
}

export async function replayEvent(eventId: string): Promise<void> {
  await deliveryQueue.add('deliver', { eventId, replay: true }, {
    jobId: `replay-${eventId}-${uuidv4()}`,
  });
}

export async function closeQueue(): Promise<void> {
  await deliveryQueue.close();
  await redisConnection.quit();
}

export { deliveryQueue };