import request from 'supertest';
import { app } from '../index';
import { prisma } from '@hookrelay/db';
import argon2 from 'argon2';

describe('Auth API', () => {
  const testEmail = 'test@example.com';
  const testPassword = 'password123';

  beforeEach(async () => {
    await prisma.user.deleteMany();
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: testEmail, password: testPassword })
        .expect(201);

      expect(res.body.user).toBeDefined();
      expect(res.body.user.email).toBe(testEmail);
      expect(res.body.accessToken).toBeDefined();
      expect(res.body.csrfToken).toBeDefined();
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('should reject duplicate email', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: testEmail, password: testPassword })
        .expect(201);

      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: testEmail, password: testPassword })
        .expect(409);

      expect(res.body.code).toBe('CONFLICT');
    });

    it('should validate email format', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'invalid', password: testPassword })
        .expect(400);

      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('should require password of at least 8 characters', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: testEmail, password: 'short' })
        .expect(400);

      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      const passwordHash = await argon2.hash(testPassword);
      await prisma.user.create({
        data: { email: testEmail, passwordHash },
      });
    });

    it('should login with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: testPassword })
        .expect(200);

      expect(res.body.user).toBeDefined();
      expect(res.body.accessToken).toBeDefined();
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('should reject invalid password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: 'wrong' })
        .expect(401);

      expect(res.body.code).toBe('UNAUTHORIZED');
    });

    it('should reject non-existent user', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nonexistent@example.com', password: testPassword })
        .expect(401);

      expect(res.body.code).toBe('UNAUTHORIZED');
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should rotate refresh token', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: testPassword });

      const cookies = Array.isArray(loginRes.headers['set-cookie'])
        ? loginRes.headers['set-cookie']
        : [loginRes.headers['set-cookie']].filter(Boolean);
      const refreshCookie = cookies.find((c: string) => c.startsWith('refreshToken='));

      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', refreshCookie)
        .expect(200);

      expect(res.body.accessToken).toBeDefined();
      expect(res.body.csrfToken).toBeDefined();
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('should reject missing refresh token', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .expect(401);

      expect(res.body.code).toBe('UNAUTHORIZED');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout and clear cookie', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: testPassword });

      const cookies = Array.isArray(loginRes.headers['set-cookie'])
        ? loginRes.headers['set-cookie']
        : [loginRes.headers['set-cookie']].filter(Boolean);
      const refreshCookie = cookies.find((c: string) => c.startsWith('refreshToken='));

      const res = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', refreshCookie)
        .expect(200);

      expect(res.body.message).toBe('Logged out successfully');
      const clearCookies = Array.isArray(res.headers['set-cookie'])
        ? res.headers['set-cookie']
        : [res.headers['set-cookie']].filter(Boolean);
      const clearCookie = clearCookies.find((c: string) => c.startsWith('refreshToken=;'));
      expect(clearCookie).toBeDefined();
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return current user with valid token', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: testPassword });

      const accessToken = loginRes.body.accessToken;

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.user).toBeDefined();
      expect(res.body.user.email).toBe(testEmail);
    });

    it('should reject missing token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .expect(401);

      expect(res.body.code).toBe('UNAUTHORIZED');
    });

    it('should reject invalid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(res.body.code).toBe('UNAUTHORIZED');
    });
  });
});