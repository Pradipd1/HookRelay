import { Router, Response } from 'express';
import { z } from 'zod';
import { validateQuery } from '../middleware/validate';
import { AuthenticatedRequest } from '../middleware/auth';
import { getDashboardStats, getChartData } from '@hookrelay/db';

const router = Router();

const chartQuerySchema = z.object({
  days: z.coerce.number().int().positive().max(90).default(7),
});

router.get('/', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const stats = await getDashboardStats(req.user!.id);
    res.json({ stats });
  } catch (error) {
    next(error);
  }
});

router.get('/charts', validateQuery(chartQuerySchema), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const charts = await getChartData(req.user!.id, req.query.days);
    res.json({ charts });
  } catch (error) {
    next(error);
  }
});

export { router as statsRoutes };