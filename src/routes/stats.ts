import { Router, Request, Response } from 'express';
import { searchService } from '../services/searchService';
import { webhookService } from '../services/webhookService';
import logger from '../utils/logger';

const router = Router();

// GET /api/stats - Get system statistics
router.get('/', async (req: Request, res: Response) => {
  try {
    const stats = await searchService.getStats();
    res.json(stats);
  } catch (error) {
    logger.error('Failed to get stats:', error);
    res.status(500).json({ error: 'Failed to retrieve statistics' });
  }
});

// POST /api/stats/test-webhooks - Test webhook connections
router.post('/test-webhooks', async (req: Request, res: Response) => {
  try {
    const results = await webhookService.testWebhooks();
    res.json({
      success: true,
      results
    });
  } catch (error) {
    logger.error('Failed to test webhooks:', error);
    res.status(500).json({ error: 'Failed to test webhooks' });
  }
});

export default router;
