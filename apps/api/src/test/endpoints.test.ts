import request from 'supertest';
import { app } from '../index';
import { prisma } from '@hookrelay/db';
import argon2 from 'argon2';

describe('Endpoints API', () => {
  let accessToken: string;
  let userId: string;

  beforeEach(async () => {
    await prisma.user.deleteMany();
    const passwordHash = await argon2.hash('password123');
    const user = await prisma.user.create({
      data: { email: 'test@example.com', passwordHash },
    });
    userId = user.id;

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'password123' });

    accessToken = loginRes.body.accessToken;
  });

  describe('POST /api/endpoints', () => {
    it('should create an endpoint with secret', async () => {
      const res = await request(app)
        .post('/api/endpoints')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Test Endpoint',
          destinationUrl: 'https://example.com/webhook',
        })
        .expect(201);

      expect(res.body.endpoint).toBeDefined();
      expect(res.body.endpoint.name).toBe('Test Endpoint');
      expect(res.body.endpoint.slug).toBeDefined();
      expect(res.body.secret).toBeDefined();
      expect(res.body.secret.length).toBe(64);
    });

    it('should require authentication', async () => {
      const res = await request(app)
        .post('/api/endpoints')
        .send({ name: 'Test', destinationUrl: 'https://example.com' })
        .expect(401);

      expect(res.body.code).toBe('UNAUTHORIZED');
    });

    it('should validate destination URL', async () => {
      const res = await request(app)
        .post('/api/endpoints')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Test', destinationUrl: 'not-a-url' })
        .expect(400);

      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/endpoints', () => {
    beforeEach(async () => {
      await prisma.endpoint.createMany({
        data: [
          { userId, name: 'Endpoint 1', slug: 'ep-1', destinationUrl: 'https://example.com/1', secretEncrypted: 'encrypted' },
          { userId, name: 'Endpoint 2', slug: 'ep-2', destinationUrl: 'https://example.com/2', secretEncrypted: 'encrypted' },
        ],
      });
    });

    it('should list user endpoints', async () => {
      const res = await request(app)
        .get('/api/endpoints')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.data).toHaveLength(2);
      expect(res.body.data[0]).not.toHaveProperty('secretEncrypted');
    });

    it('should not return other users endpoints', async () => {
      const otherUser = await prisma.user.create({
        data: { email: 'other@example.com', passwordHash: await argon2.hash('password') },
      });
      await prisma.endpoint.create({
        data: { userId: otherUser.id, name: 'Other', slug: 'other', destinationUrl: 'https://example.com/other', secretEncrypted: 'encrypted' },
      });

      const res = await request(app)
        .get('/api/endpoints')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.data).toHaveLength(2);
    });
  });

  describe('GET /api/endpoints/:id', () => {
    let endpointId: string;

    beforeEach(async () => {
      const endpoint = await prisma.endpoint.create({
        data: { userId, name: 'Test', slug: 'test', destinationUrl: 'https://example.com', secretEncrypted: 'encrypted' },
      });
      endpointId = endpoint.id;
    });

    it('should return endpoint without secret', async () => {
      const res = await request(app)
        .get(`/api/endpoints/${endpointId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.endpoint).toBeDefined();
      expect(res.body.endpoint.secretEncrypted).toBeUndefined();
    });

    it('should return 404 for non-existent endpoint', async () => {
      const res = await request(app)
        .get('/api/endpoints/clxxxxxxxxxxxxxxxxxxxx')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('should not return other users endpoint', async () => {
      const otherUser = await prisma.user.create({
        data: { email: 'other@example.com', passwordHash: await argon2.hash('password') },
      });
      const otherEndpoint = await prisma.endpoint.create({
        data: { userId: otherUser.id, name: 'Other', slug: 'other', destinationUrl: 'https://example.com', secretEncrypted: 'encrypted' },
      });

      const res = await request(app)
        .get(`/api/endpoints/${otherEndpoint.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);
    });
  });

  describe('PATCH /api/endpoints/:id', () => {
    let endpointId: string;

    beforeEach(async () => {
      const endpoint = await prisma.endpoint.create({
        data: { userId, name: 'Test', slug: 'test', destinationUrl: 'https://example.com', secretEncrypted: 'encrypted' },
      });
      endpointId = endpoint.id;
    });

    it('should update endpoint', async () => {
      const res = await request(app)
        .patch(`/api/endpoints/${endpointId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Updated', paused: true })
        .expect(200);

      expect(res.body.endpoint.name).toBe('Updated');
      expect(res.body.endpoint.paused).toBe(true);
    });
  });

  describe('DELETE /api/endpoints/:id', () => {
    let endpointId: string;

    beforeEach(async () => {
      const endpoint = await prisma.endpoint.create({
        data: { userId, name: 'Test', slug: 'test', destinationUrl: 'https://example.com', secretEncrypted: 'encrypted' },
      });
      endpointId = endpoint.id;
    });

    it('should delete endpoint', async () => {
      await request(app)
        .delete(`/api/endpoints/${endpointId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      const count = await prisma.endpoint.count({ where: { id: endpointId } });
      expect(count).toBe(0);
    });
  });

  describe('POST /api/endpoints/:id/rotate-secret', () => {
    let endpointId: string;

    beforeEach(async () => {
      const endpoint = await prisma.endpoint.create({
        data: { userId, name: 'Test', slug: 'test', destinationUrl: 'https://example.com', secretEncrypted: 'encrypted' },
      });
      endpointId = endpoint.id;
    });

    it('should rotate secret', async () => {
      const res = await request(app)
        .post(`/api/endpoints/${endpointId}/rotate-secret`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.secret).toBeDefined();
      expect(res.body.secret.length).toBe(64);
    });
  });
});