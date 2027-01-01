import { prisma } from '@hookrelay/db';
import { Queue } from 'bullmq';

let deliveryQueue: Queue | null = null;

export function setRequeueDeliveryQueue(queue: Queue): void {
  deliveryQueue = queue;
}

export async function requeueStuckEvents(olderThanMinutes = 10): Promise<number> {
  if (!deliveryQueue) {
    throw new Error('Delivery queue not initialized for requeue job');
  }

  const threshold = new Date(Date.now() - olderThanMinutes * 60 * 1000);

  const stuckEvents = await prisma.event.findMany({
    where: {
      status: 'PENDING',
      nextRetryAt: { lte: threshold },
      attemptCount: { lt: 6 },
    },
    take: 100,
  });

  let requeued = 0;
  for (const event of stuckEvents) {
    await deliveryQueue.add('deliver', { eventId: event.id }, {
      jobId: `deliver-${event.id}`,
    });
    requeued++;
  }

  if (requeued > 0) {
    console.log(`Requeued ${requeued} stuck events`);
  }

  return requeued;
}