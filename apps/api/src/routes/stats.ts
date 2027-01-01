import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { validateQuery } from '../middleware/validate';
import { getDashboardStats, getChartData } from '@hookrelay/db';

const router: Router = Router();

const chartQuerySchema = z.object({
  days: z.coerce.number().int().positive().max(90).default(7),
});

router.get('/', async (req: Request, res: Response, next) => {
  try {
    const stats = await getDashboardStats(req.user!.id);
    res.json({ stats });
  } catch (error) {
    next(error);
  }
});

router.get('/charts', validateQuery(chartQuerySchema), async (req: Request, res: Response, next) => {
  try {
    const days = req.query.days ? parseInt(req.query.days as string, 10) : undefined;
    const charts = await getChartData(req.user!.id, days);
    res.json({ charts });
  } catch (error) {
    next(error);
  }
});

export { router as statsRoutes };