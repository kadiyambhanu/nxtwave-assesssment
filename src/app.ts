import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Import routes
import emailRoutes from './routes/emails';
import accountRoutes from './routes/accounts';
import statsRoutes from './routes/stats';

// Import services
import { imapService } from './services/imapService';
import { aiService } from './services/aiService';
import { initializeElasticsearch, initializeVectorStorage } from './config/database';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());
app.use(cors());

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Create logs directory if it doesn't exist
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// API routes
app.use('/api/emails', emailRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/stats', statsRoutes);

// Health check endpoint
app.get('/health', (req: express.Request, res: express.Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Serve static files for frontend
app.use(express.static(path.join(__dirname, '../public')));

// Serve frontend HTML
app.get('/', (req: express.Request, res: express.Response) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

// 404 handler
app.use('*', (req: express.Request, res: express.Response) => {
  res.status(404).json({
    error: 'Not found',
    message: 'The requested resource was not found'
  });
});

// Initialize services
async function initializeServices() {
  try {
    console.log('Initializing services...');
    
    // Initialize databases
    await initializeElasticsearch();
    await initializeVectorStorage();
    
    // Initialize AI service with product data
    await aiService.initializeProductData();
    
    // Start IMAP service
    await imapService.start();
    
    console.log('All services initialized successfully');
  } catch (error) {
    console.error('Failed to initialize services:', error);
    process.exit(1);
  }
}

// Start server
async function startServer() {
  try {
    await initializeServices();
    
    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📧 IMAP service: ${process.env.EMAIL_ACCOUNTS || 'Not configured'}`);
      console.log(`🔍 Elasticsearch: ${process.env.ELASTICSEARCH_URL || 'http://localhost:9200'}`);
      console.log(`🧠 Qdrant: ${process.env.QDRANT_URL || 'http://localhost:6333'}`);
      console.log(`🤖 Gemini API: ${process.env.GEMINI_API_KEY ? 'Configured' : 'Not configured'}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await imapService.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await imapService.stop();
  process.exit(0);
});

// Start the server
startServer();

export default app;
