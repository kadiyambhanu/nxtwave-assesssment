import { Router, Request, Response } from 'express';
import { imapService } from '../services/imapService';
import logger from '../utils/logger';

const router = Router();

// GET /api/accounts - Get all configured accounts
router.get('/', async (req: Request, res: Response) => {
  try {
    const connections = imapService.getConnections();
    const accounts = Array.from(connections.values()).map(connection => ({
      id: connection.accountId,
      email: connection.accountId,
      isConnected: connection.isConnected,
      lastActivity: connection.lastActivity
    }));

    res.json(accounts);
  } catch (error) {
    logger.error('Failed to get accounts:', error);
    res.status(500).json({ error: 'Failed to retrieve accounts' });
  }
});

// GET /api/accounts/:id/status - Get connection status for specific account
router.get('/:id/status', async (req: Request, res: Response) => {
  try {
    const connections = imapService.getConnections();
    const connection = connections.get(req.params.id);
    
    if (!connection) {
      return res.status(404).json({ error: 'Account not found' });
    }

    res.json({
      id: connection.accountId,
      isConnected: connection.isConnected,
      lastActivity: connection.lastActivity
    });
  } catch (error) {
    logger.error('Failed to get account status:', error);
    res.status(500).json({ error: 'Failed to retrieve account status' });
  }
});

export default router;
