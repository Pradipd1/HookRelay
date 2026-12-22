import { Router, Response } from 'express';
import { z } from 'zod';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import { AuthenticatedRequest } from '../middleware/auth';
import { ApiError } from '../middleware/errorHandler';
import {
  createEndpoint,
  findEndpointById,
  listEndpoints,
  updateEndpoint,
  deleteEndpoint,
  getEndpointSecret,
  rotateEndpointSecret,
} from '@hookrelay/db';

const router = Router();

const createEndpointSchema = z.object({
  name: z.string().min(1).max(100),
  destinationUrl: z.string().url(),
  verifySignature: z.boolean().default(false),
  rateLimit: z.number().int().positive().max(10000).default(100),
  rateLimitWindowMs: z.number().int().positive().max(3600000).default(60000),
});

const updateEndpointSchema = createEndpointSchema.partial().extend({
  paused: z.boolean().optional(),
});

const idParamSchema = z.object({
  id: z.string().cuid(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

router.post('/', validateBody(createEndpointSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { endpoint, secret } = await createEndpoint(req.user!.id, req.body);
    res.status(201).json({ endpoint, secret });
  } catch (error) {
    next(error);
  }
});

router.get('/', validateQuery(listQuerySchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const endpoints = await listEndpoints(req.user!.id);
    res.json({ data: endpoints });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', validateParams(idParamSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const endpoint = await findEndpointById(req.params.id, req.user!.id);
    if (!endpoint) {
      return next(ApiError.notFound('Endpoint not found'));
    }
    res.json({ endpoint });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', validateParams(idParamSchema), validateBody(updateEndpointSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const endpoint = await updateEndpoint(req.params.id, req.user!.id, req.body);
    if (!endpoint) {
      return next(ApiError.notFound('Endpoint not found'));
    }
    res.json({ endpoint });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', validateParams(idParamSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const deleted = await deleteEndpoint(req.params.id, req.user!.id);
    if (!deleted) {
      return next(ApiError.notFound('Endpoint not found'));
    }
    res.json({ message: 'Endpoint deleted' });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/secret', validateParams(idParamSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const secret = await getEndpointSecret(req.params.id, req.user!.id);
    if (!secret) {
      return next(ApiError.notFound('Endpoint not found'));
    }
    res.json({ secret });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/rotate-secret', validateParams(idParamSchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const secret = await rotateEndpointSecret(req.params.id, req.user!.id);
    if (!secret) {
      return next(ApiError.notFound('Endpoint not found'));
    }
    res.json({ secret });
  } catch (error) {
    next(error);
  }
});

export { router as endpointRoutes };