import { Router, Response, Request } from 'express';
import { z } from 'zod';
import { validateParams, validateQuery } from '../middleware/validate';
import { ApiError } from '../middleware/errorHandler';
import { io } from '../index';
import {
  findEventById,
  listEvents,
  updateEventStatus,
} from '@hookrelay/db';
import type { EventStatus } from '@hookrelay/shared';
import { replayEvent } from '../services/delivery';

const router: Router = Router();

const idParamSchema = z.object({
  id: z.string().cuid(),
});

const listQuerySchema = z.object({
  endpointId: z.string().cuid().optional(),
  status: z.enum(['pending', 'delivered', 'retrying', 'dead']).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

router.get('/', validateQuery(listQuerySchema), async (req: Request, res: Response, next) => {
  try {
    const result = await listEvents(req.user!.id, req.query as unknown as { page: number; limit: number; status?: EventStatus; endpointId?: string });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', validateParams(idParamSchema), async (req: Request, res: Response, next) => {
  try {
    const event = await findEventById(req.params.id, req.user!.id);
    if (!event) {
      return next(ApiError.notFound('Event not found'));
    }
    res.json({ event });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/replay', validateParams(idParamSchema), async (req: Request, res: Response, next) => {
  try {
    const event = await findEventById(req.params.id, req.user!.id);
    if (!event) {
      return next(ApiError.notFound('Event not found'));
    }

    if (event.status === 'delivered') {
      return next(ApiError.badRequest('Cannot replay delivered event'));
    }

    await updateEventStatus(event.id, 'pending', 0, null);
    await replayEvent(event.id);

    const updatedEvent = await findEventById(event.id, req.user!.id);

    io.to(`user:${req.user!.id}`).emit('event:updated', updatedEvent);

    res.json({ event: updatedEvent });
  } catch (error) {
    next(error);
  }
});

export { router as eventRoutes };