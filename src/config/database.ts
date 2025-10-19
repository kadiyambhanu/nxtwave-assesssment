import { Client } from '@elastic/elasticsearch';
import logger from '../utils/logger';

// Elasticsearch client
export const elasticsearchClient = new Client({
  node: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
  requestTimeout: 30000,
  maxRetries: 3,
  resurrectStrategy: 'ping'
});

// Simple in-memory vector storage for demo purposes
export const vectorStorage = new Map<string, { embedding: number[], content: string, metadata: any }>();

// Initialize Elasticsearch index
export async function initializeElasticsearch(): Promise<void> {
  try {
    const indexName = 'emails';
    
    // Check if Elasticsearch is available
    try {
      await elasticsearchClient.ping();
    } catch (error) {
      logger.warn('Elasticsearch is not available. Using in-memory storage for development.');
      return;
    }
    
    // Check if index exists
    const exists = await elasticsearchClient.indices.exists({ index: indexName });
    
    if (!exists) {
      await elasticsearchClient.indices.create({
        index: indexName,
        mappings: {
          properties: {
            id: { type: 'keyword' },
            accountId: { type: 'keyword' },
            folder: { type: 'keyword' },
            subject: { 
              type: 'text',
              analyzer: 'standard',
              fields: {
                keyword: { type: 'keyword' }
              }
            },
            body: { 
              type: 'text',
              analyzer: 'standard'
            },
            from: { 
              type: 'text',
              fields: {
                keyword: { type: 'keyword' }
              }
            },
            to: { type: 'keyword' },
            date: { type: 'date' },
            aiCategory: { type: 'keyword' },
            indexedAt: { type: 'date' },
            threadId: { type: 'keyword' },
            inReplyTo: { type: 'keyword' },
            references: { type: 'keyword' }
          }
        },
        settings: {
          number_of_shards: 1,
          number_of_replicas: 0,
          analysis: {
            analyzer: {
              email_analyzer: {
                type: 'custom',
                tokenizer: 'standard',
                filter: ['lowercase', 'stop']
              }
            }
          }
        }
      });
      
      logger.info('Elasticsearch index created successfully');
    } else {
      logger.info('Elasticsearch index already exists');
    }
  } catch (error) {
    logger.warn('Failed to initialize Elasticsearch, using in-memory storage:', error);
    // Don't throw error, continue with in-memory storage
  }
}

// Initialize vector storage
export async function initializeVectorStorage(): Promise<void> {
  try {
    // Clear existing data
    vectorStorage.clear();
    logger.info('Vector storage initialized');
  } catch (error) {
    logger.error('Failed to initialize vector storage:', error);
    throw error;
  }
}
