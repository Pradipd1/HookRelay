import request from 'supertest';
import { app } from '../index';
import { prisma } from '@hookrelay/db';
import argon2 from 'argon2';
import crypto from 'crypto';

describe('Ingest API', () => {
  let endpointId: string;
  let secret: string;
  let slug: string;

  beforeEach(async () => {
    await prisma.user.deleteMany();
    await prisma.endpoint.deleteMany();

    const passwordHash = await argon2.hash('password123');
    const user = await prisma.user.create({
      data: { email: 'test@example.com', passwordHash },
    });

    secret = 'test-secret-' + crypto.randomBytes(16).toString('hex');
    const { encrypt } = await import('@hookrelay/db');
    const secretEncrypted = encrypt(secret);

    const endpoint = await prisma.endpoint.create({
      data: {
        userId: user.id,
        name: 'Test',
        slug: 'test-endpoint',
        destinationUrl: 'https://example.com/webhook',
        secretEncrypted,
        verifySignature: false,
      },
    });

    endpointId = endpoint.id;
    slug = endpoint.slug;
  });

  describe('POST /in/:slug', () => {
    it('should accept event and return 202', async () => {
      const res = await request(app)
        .post(`/in/${slug}`)
        .send({ test: 'data' })
        .expect(202);

      expect(res.body.id).toBeDefined();
      expect(res.body.status).toBe('pending');
    });

    it('should return 404 for non-existent slug', async () => {
      const res = await request(app)
        .post('/in/non-existent')
        .send({ test: 'data' })
        .expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('should return 403 for paused endpoint', async () => {
      await prisma.endpoint.update({
        where: { id: endpointId },
        data: { paused: true },
      });

      const res = await request(app)
        .post(`/in/${slug}`)
        .send({ test: 'data' })
        .expect(403);

      expect(res.body.code).toBe('ENDPOINT_PAUSED');
    });

    it('should enforce rate limit', async () => {
      await prisma.endpoint.update({
        where: { id: endpointId },
        data: { rateLimit: 2, rateLimitWindowMs: 60000 },
      });

      await request(app).post(`/in/${slug}`).send({ a: 1 }).expect(202);
      await request(app).post(`/in/${slug}`).send({ a: 2 }).expect(202);
      const res = await request(app).post(`/in/${slug}`).send({ a: 3 }).expect(429);

      expect(res.body.code).toBe('RATE_LIMITED');
    });

    it('should deduplicate by idempotency key', async () => {
      const idempotencyKey = 'idem-' + crypto.randomBytes(8).toString('hex');

      const res1 = await request(app)
        .post(`/in/${slug}`)
        .set('Idempotency-Key', idempotencyKey)
        .send({ test: 'data' })
        .expect(202);

      const res2 = await request(app)
        .post(`/in/${slug}`)
        .set('Idempotency-Key', idempotencyKey)
        .send({ test: 'different' })
        .expect(202);

      expect(res2.body.duplicate).toBe(true);
      expect(res2.body.id).toBe(res1.body.id);
    });

    it('should verify HMAC signature when enabled', async () => {
      await prisma.endpoint.update({
        where: { id: endpointId },
        data: { verifySignature: true },
      });

      const body = JSON.stringify({ test: 'signed' });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = crypto
        .createHmac('sha256', secret)
        .update(`${timestamp}.${body}`)
        .digest('hex');

      const res = await request(app)
        .post(`/in/${slug}`)
        .set('X-Webhook-Signature', signature)
        .set('X-Webhook-Timestamp', String(timestamp))
        .send({ test: 'signed' })
        .expect(202);

      expect(res.body.id).toBeDefined();
    });

    it('should reject invalid signature', async () => {
      await prisma.endpoint.update({
        where: { id: endpointId },
        data: { verifySignature: true },
      });

      const res = await request(app)
        .post(`/in/${slug}`)
        .set('X-Webhook-Signature', 'invalid')
        .set('X-Webhook-Timestamp', String(Math.floor(Date.now() / 1000)))
        .send({ test: 'signed' })
        .expect(401);

      expect(res.body.code).toBe('INVALID_SIGNATURE');
    });

    it('should reject old timestamp', async () => {
      await prisma.endpoint.update({
        where: { id: endpointId },
        data: { verifySignature: true },
      });

      const timestamp = Math.floor(Date.now() / 1000) - 400;
      const body = JSON.stringify({ test: 'old' });
      const signature = crypto
        .createHmac('sha256', secret)
        .update(`${timestamp}.${body}`)
        .digest('hex');

      const res = await request(app)
        .post(`/in/${slug}`)
        .set('X-Webhook-Signature', signature)
        .set('X-Webhook-Timestamp', String(timestamp))
        .send({ test: 'old' })
        .expect(400);

      expect(res.body.code).toBe('INVALID_TIMESTAMP');
    });

    it('should save headers and raw body', async () => {
      await request(app)
        .post(`/in/${slug}`)
        .set('X-Custom-Header', 'custom-value')
        .send({ foo: 'bar' })
        .expect(202);

      const events = await prisma.event.findMany();
      expect(events).toHaveLength(1);
      expect((events[0].headers as Record<string, string>)['x-custom-header']).toBe('custom-value');
      expect(events[0].body).toBe('{"foo":"bar"}');
    });
  });
});