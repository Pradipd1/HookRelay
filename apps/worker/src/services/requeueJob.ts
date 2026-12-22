import { prisma } from '@hookrelay/db';
import { enqueueDelivery } from '../../api/src/services/delivery';

export async function requeueStuckEvents(olderThanMinutes = 10): Promise<number> {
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
    await enqueueDelivery(event.id);
    requeued++;
  }

  if (requeued > 0) {
    console.log(`Requeued ${requeued} stuck events`);
  }

  return requeued;
}