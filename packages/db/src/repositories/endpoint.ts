import { prisma } from '../client';
import { encrypt, decrypt } from '../encryption';
import type { Endpoint, EndpointPublic, CreateEndpointInput, UpdateEndpointInput } from '@hookrelay/shared';
import { randomBytes } from 'crypto';

function generateSlug(): string {
  const adjectives = ['swift', 'silent', 'bright', 'calm', 'keen', 'bold', 'wise', 'swift'];
  const nouns = ['river', 'mountain', 'forest', 'ocean', 'desert', 'valley', 'summit', 'horizon'];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const num = randomBytes(2).toString('hex');
  return `${adj}-${noun}-${num}`;
}

function generateSecret(): string {
  return randomBytes(32).toString('hex');
}

export async function createEndpoint(
  userId: string,
  input: CreateEndpointInput
): Promise<{ endpoint: EndpointPublic; secret: string }> {
  const slug = generateSlug();
  const secret = generateSecret();
  const secretEncrypted = encrypt(secret);

  const endpoint = await prisma.endpoint.create({
    data: {
      userId,
      name: input.name,
      slug,
      destinationUrl: input.destinationUrl,
      secretEncrypted,
      verifySignature: input.verifySignature,
      rateLimit: input.rateLimit,
      rateLimitWindowMs: input.rateLimitWindowMs,
    },
  });

  const { secretEncrypted: _secretEncrypted, ...publicEndpoint } = endpoint;
  return { endpoint: publicEndpoint, secret };
}

export async function findEndpointById(id: string, userId: string): Promise<EndpointPublic | null> {
  const endpoint = await prisma.endpoint.findFirst({
    where: { id, userId },
  });

  if (!endpoint) return null;

  const { secretEncrypted: _secretEncrypted, ...publicEndpoint } = endpoint;
  return publicEndpoint;
}

export async function findEndpointBySlug(slug: string): Promise<Endpoint | null> {
  return prisma.endpoint.findUnique({
    where: { slug },
  });
}

export async function listEndpoints(userId: string): Promise<EndpointPublic[]> {
  const endpoints = await prisma.endpoint.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

  return endpoints.map((e: Endpoint) => {
    const { secretEncrypted: _secretEncrypted, ...rest } = e;
    return rest;
  });
}

export async function updateEndpoint(
  id: string,
  userId: string,
  input: UpdateEndpointInput
): Promise<EndpointPublic | null> {
  const endpoint = await prisma.endpoint.findFirst({
    where: { id, userId },
  });

  if (!endpoint) return null;

  const updated = await prisma.endpoint.update({
    where: { id },
    data: input,
  });

  const { secretEncrypted: _secretEncrypted, ...publicEndpoint } = updated;
  return publicEndpoint;
}

export async function deleteEndpoint(id: string, userId: string): Promise<boolean> {
  const result = await prisma.endpoint.deleteMany({
    where: { id, userId },
  });
  return result.count > 0;
}

export async function getEndpointSecret(endpointId: string, userId: string): Promise<string | null> {
  const endpoint = await prisma.endpoint.findFirst({
    where: { id: endpointId, userId },
    select: { secretEncrypted: true },
  });

  if (!endpoint) return null;

  return decrypt(endpoint.secretEncrypted);
}

export async function rotateEndpointSecret(endpointId: string, userId: string): Promise<string | null> {
  const endpoint = await prisma.endpoint.findFirst({
    where: { id: endpointId, userId },
  });

  if (!endpoint) return null;

  const newSecret = generateSecret();
  const secretEncrypted = encrypt(newSecret);

  await prisma.endpoint.update({
    where: { id: endpointId },
    data: { secretEncrypted },
  });

  return newSecret;
}

export async function findEndpointsForRetry(): Promise<Endpoint[]> {
  return prisma.endpoint.findMany({
    where: {
      paused: false,
    },
    take: 100,
  });
}