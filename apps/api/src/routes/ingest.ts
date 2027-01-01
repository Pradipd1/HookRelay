import { Router, Response, Request } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { validateParams } from '../middleware/validate';
import { createEndpointRateLimiter } from '../middleware/rateLimiters';
import { ApiError } from '../middleware/errorHandler';
import { io } from '../index';
import {
  findEndpointBySlug,
  createEvent,
  findEventByIdempotencyKey,
} from '@hookrelay/db';
import { decrypt } from '@hookrelay/db';
import { enqueueDelivery } from '../services/delivery';

const router: Router = Router();

const slugParamSchema = z.object({
  slug: z.string().min(3).max(64).regex(/^[a-z0-9-]+$/),
});

const ingestBodySchema = z.object({
  headers: z.record(z.string()).optional(),
  body: z.string().max(256 * 1024).optional(),
});

router.post(
  '/:slug',
  validateParams(slugParamSchema),
  async (req, res, next) => {
    try {
      const endpoint = await findEndpointBySlug(req.params.slug);
      if (!endpoint) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Endpoint not found' });
      }

      if (endpoint.paused) {
        return res.status(403).json({ code: 'ENDPOINT_PAUSED', message: 'Endpoint is paused' });
      }

      const rateLimiter = createEndpointRateLimiter(endpoint.id, endpoint.rateLimit, endpoint.rateLimitWindowMs);
      await new Promise<void>((resolve, reject) => {
        rateLimiter(req, res, (err) => err ? reject(err) : resolve());
      });

      const rawBody = (req as any).rawBody || JSON.stringify(req.body) || '';
      const headers = req.headers as Record<string, string>;

      const idempotencyKey = headers['idempotency-key'] || null;

      if (endpoint.verifySignature) {
        const signature = headers['x-webhook-signature'] || headers['x-signature'];
        const timestamp = headers['x-webhook-timestamp'] || headers['x-timestamp'];

        if (!signature || !timestamp) {
          return res.status(400).json({ code: 'MISSING_SIGNATURE', message: 'Signature and timestamp required' });
        }

        const secret = decrypt(endpoint.secretEncrypted);
        const expectedSignature = crypto
          .createHmac('sha256', secret)
          .update(`${timestamp}.${rawBody}`)
          .digest('hex');

        const signatureBuffer = Buffer.from(signature);
        const expectedBuffer = Buffer.from(expectedSignature);
        if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
          return res.status(401).json({ code: 'INVALID_SIGNATURE', message: 'Invalid signature' });
        }

        const timestampMs = parseInt(timestamp, 10);
        // Handle both seconds (10 digits) and milliseconds (13 digits) timestamps
        const timestampInMs = timestampMs < 1e12 ? timestampMs * 1000 : timestampMs;
        if (isNaN(timestampMs) || Math.abs(Date.now() - timestampInMs) > 5 * 60 * 1000) {
          return res.status(400).json({ code: 'INVALID_TIMESTAMP', message: 'Timestamp too old or invalid' });
        }
      }

      if (idempotencyKey) {
        const existing = await findEventByIdempotencyKey(endpoint.id, idempotencyKey);
        if (existing) {
          return res.status(202).json({
            id: existing.id,
            status: existing.status,
            duplicate: true
          });
        }
      }

      const event = await createEvent({
        endpointId: endpoint.id,
        headers: headers,
        body: rawBody,
        idempotencyKey,
      });

      await enqueueDelivery(event.id);

      io.to(`user:${endpoint.userId}`).emit('event:created', {
        id: event.id,
        endpointId: event.endpointId,
        status: event.status,
        receivedAt: event.receivedAt,
      });

      res.status(202).json({ id: event.id, status: event.status });
    } catch (error) {
      next(error);
    }
  }
);

export { router as ingestRoutes };