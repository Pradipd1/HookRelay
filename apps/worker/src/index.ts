import 'dotenv/config';
import { Worker, Queue } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '@hookrelay/db';
import { processDelivery, setDeliveryQueue } from './services/deliveryProcessor';
import { requeueStuckEvents, setRequeueDeliveryQueue } from './services/requeueJob';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const connection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  retryStrategy: (times) => Math.min(times * 50, 2000),
});

connection.on('error', (err) => console.error('Worker Redis error:', err));
connection.on('connect', () => console.log('Worker connected to Redis'));

const deliveryQueue = new Queue('delivery', {
  connection,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 1,
  },
});

setDeliveryQueue(deliveryQueue);
setRequeueDeliveryQueue(deliveryQueue);

const deliveryWorker = new Worker('delivery', async (job) => {
  const { eventId, replay } = job.data;
  await processDelivery(eventId, replay);
}, {
  connection,
  concurrency: 5,
  limiter: { max: 100, duration: 60000 },
});

deliveryWorker.on('completed', (job) => {
  console.log(`Job ${job.id} completed`);
});

deliveryWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

deliveryWorker.on('error', (err) => {
  console.error('Worker error:', err);
});

setInterval(async () => {
  try {
    await requeueStuckEvents();
  } catch (error) {
    console.error('Requeue job failed:', error);
  }
}, 5 * 60 * 1000);

console.log('Worker started');

process.on('SIGTERM', async () => {
  console.log('Shutting down worker...');
  await deliveryWorker.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('Shutting down worker...');
  await deliveryWorker.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
});