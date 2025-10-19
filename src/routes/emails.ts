import { Router, Request, Response } from 'express';
import { searchService } from '../services/searchService';
import { aiService } from '../services/aiService';
import { SearchFilters } from '../types/email';
import logger from '../utils/logger';

const router = Router();

// GET /api/emails - Get all emails with optional filters
router.get('/', async (req: Request, res: Response) => {
  try {
    const filters: SearchFilters = {
      query: req.query.q as string,
      accountId: req.query.account as string,
      folder: req.query.folder as string,
      aiCategory: req.query.category as string,
      from: req.query.from as string,
      to: req.query.to as string,
      dateFrom: req.query.dateFrom as string,
      dateTo: req.query.dateTo as string,
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 20
    };

    const result = await searchService.searchEmails(filters);
    res.json(result);
  } catch (error) {
    logger.error('Failed to search emails:', error);
    res.status(500).json({ error: 'Failed to search emails' });
  }
});

// GET /api/emails/:id - Get specific email
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const email = await searchService.getEmailById(req.params.id);
    if (!email) {
      return res.status(404).json({ error: 'Email not found' });
    }
    res.json(email);
  } catch (error) {
    logger.error('Failed to get email:', error);
    res.status(500).json({ error: 'Failed to retrieve email' });
  }
});

// POST /api/emails/:id/suggest-reply - Generate AI suggested reply
router.post('/:id/suggest-reply', async (req: Request, res: Response) => {
  try {
    const email = await searchService.getEmailById(req.params.id);
    if (!email) {
      return res.status(404).json({ error: 'Email not found' });
    }

    const suggestion = await aiService.suggestReply(req.params.id, email);
    res.json(suggestion);
  } catch (error) {
    logger.error('Failed to suggest reply:', error);
    res.status(500).json({ error: 'Failed to generate reply suggestion' });
  }
});

// PUT /api/emails/:id/category - Update email category
router.put('/:id/category', async (req: Request, res: Response) => {
  try {
    const { category } = req.body;
    if (!category) {
      return res.status(400).json({ error: 'Category is required' });
    }

    const validCategories = ['Interested', 'Meeting Booked', 'Not Interested', 'Spam', 'Out of Office', 'Uncategorized'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    const success = await searchService.updateEmailCategory(req.params.id, category);
    if (!success) {
      return res.status(500).json({ error: 'Failed to update category' });
    }

    res.json({ success: true, category });
  } catch (error) {
    logger.error('Failed to update category:', error);
    res.status(500).json({ error: 'Failed to update category' });
  }
});

// GET /api/emails/account/:accountId - Get emails by account
router.get('/account/:accountId', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const emails = await searchService.getEmailsByAccount(req.params.accountId, limit);
    res.json(emails);
  } catch (error) {
    logger.error('Failed to get emails by account:', error);
    res.status(500).json({ error: 'Failed to retrieve emails for account' });
  }
});

// GET /api/emails/category/:category - Get emails by category
router.get('/category/:category', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const emails = await searchService.getEmailsByCategory(req.params.category, limit);
    res.json(emails);
  } catch (error) {
    logger.error('Failed to get emails by category:', error);
    res.status(500).json({ error: 'Failed to retrieve emails by category' });
  }
});

export default router;
