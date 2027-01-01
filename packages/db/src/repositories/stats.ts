import { prisma } from '../client';
import type { Stats, ChartData, TimeSeriesPoint } from '@hookrelay/shared';
import { subDays, startOfDay, endOfDay, eachDayOfInterval, format } from 'date-fns';

export async function getDashboardStats(userId: string): Promise<Stats> {
  const [totalEvents, deliveredEvents, pendingEvents, deadEvents, attempts] = await Promise.all([
    prisma.event.count({ where: { endpoint: { userId } } }),
    prisma.event.count({ where: { endpoint: { userId }, status: 'DELIVERED' } }),
    prisma.event.count({ where: { endpoint: { userId }, status: 'PENDING' } }),
    prisma.event.count({ where: { endpoint: { userId }, status: 'DEAD' } }),
    prisma.attempt.findMany({
      where: {
        event: { endpoint: { userId } },
        status: 'SUCCESS',
      },
      select: { durationMs: true },
    }),
  ]);

  const attemptsTyped = attempts as { durationMs: number }[];

  const successRate = totalEvents > 0 ? (deliveredEvents / totalEvents) * 100 : 0;
  const durations = attemptsTyped.map((a) => a.durationMs).sort((a: number, b: number) => a - b);
  const avgLatencyMs = durations.length > 0
    ? durations.reduce((a: number, b: number) => a + b, 0) / durations.length
    : 0;
  const p95LatencyMs = durations.length > 0
    ? durations[Math.floor(durations.length * 0.95)]
    : 0;

  return {
    totalEvents,
    deliveredEvents,
    pendingEvents,
    deadEvents,
    successRate: Math.round(successRate * 100) / 100,
    avgLatencyMs: Math.round(avgLatencyMs),
    p95LatencyMs: Math.round(p95LatencyMs),
  };
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a: number, b: number) => a - b);
  const index = Math.ceil(p * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

export async function getChartData(userId: string, days = 7): Promise<ChartData> {
  const to = endOfDay(new Date());
  const from = startOfDay(subDays(new Date(), days - 1));
  const daysArray = eachDayOfInterval({ start: from, end: to });

  const [events, attempts] = await Promise.all([
    prisma.event.findMany({
      where: {
        endpoint: { userId },
        receivedAt: { gte: from, lte: to },
      },
      select: {
        status: true,
        receivedAt: true,
      },
    }),
    prisma.attempt.findMany({
      where: {
        event: { endpoint: { userId } },
        createdAt: { gte: from, lte: to },
      },
      select: {
        status: true,
        durationMs: true,
        createdAt: true,
      },
    }),
  ]);

  const volumeMap = new Map<string, number>();
  const successMap = new Map<string, { total: number; success: number }>();
  const latencyMap = new Map<string, number[]>();

  for (const day of daysArray) {
    const key = format(day, 'yyyy-MM-dd');
    volumeMap.set(key, 0);
    successMap.set(key, { total: 0, success: 0 });
    latencyMap.set(key, []);
  }

  for (const event of events) {
    const key = format(event.receivedAt, 'yyyy-MM-dd');
    volumeMap.set(key, (volumeMap.get(key) || 0) + 1);
  }

  for (const attempt of attempts) {
    const key = format(attempt.createdAt, 'yyyy-MM-dd');
    const stats = successMap.get(key);
    if (stats) {
      stats.total++;
      if (attempt.status === 'SUCCESS') stats.success++;
    }
    if (attempt.status === 'SUCCESS') {
      const latencies = latencyMap.get(key);
      if (latencies) latencies.push(attempt.durationMs);
    }
  }

  const volume: TimeSeriesPoint[] = [];
  const successRate: TimeSeriesPoint[] = [];
  const latencyMedian: TimeSeriesPoint[] = [];
  const latencyP95: TimeSeriesPoint[] = [];

  for (const day of daysArray) {
    const key = format(day, 'yyyy-MM-dd');
    const timestamp = new Date(day);

    volume.push({ timestamp, value: volumeMap.get(key) || 0 });

    const stats = successMap.get(key);
    const rate = stats && stats.total > 0 ? (stats.success / stats.total) * 100 : 0;
    successRate.push({ timestamp, value: Math.round(rate * 100) / 100 });

    const latencies = latencyMap.get(key) || [];
    latencyMedian.push({ timestamp, value: Math.round(percentile(latencies, 0.5)) });
    latencyP95.push({ timestamp, value: Math.round(percentile(latencies, 0.95)) });
  }

  return { volume, successRate, latencyMedian, latencyP95 };
}