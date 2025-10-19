import { elasticsearchClient } from '../config/database';
import { memoryStorage } from './memoryStorage';
import { SearchFilters, SearchResult, EmailDocument } from '../types/email';
import logger from '../utils/logger';

export class SearchService {
  public async searchEmails(filters: SearchFilters): Promise<SearchResult> {
    // Check if Elasticsearch is available
    try {
      await elasticsearchClient.ping();
    } catch (error) {
      logger.warn('Elasticsearch not available, using memory storage');
      return memoryStorage.searchEmails(filters);
    }

    try {
      const {
        query,
        accountId,
        folder,
        aiCategory,
        from,
        to,
        dateFrom,
        dateTo,
        page = 1,
        limit = 20
      } = filters;

      const fromIndex = (page - 1) * limit;
      const size = Math.min(limit, 100); // Max 100 results per page

      // Build the query
      const esQuery: any = {
        bool: {
          must: [],
          filter: []
        }
      };

      // Text search
      if (query) {
        esQuery.bool.must.push({
          multi_match: {
            query: query,
            fields: ['subject^2', 'body', 'from', 'to'],
            type: 'best_fields',
            fuzziness: 'AUTO'
          }
        });
      }

      // Filters
      if (accountId) {
        esQuery.bool.filter.push({
          term: { accountId: accountId }
        });
      }

      if (folder) {
        esQuery.bool.filter.push({
          term: { folder: folder }
        });
      }

      if (aiCategory) {
        esQuery.bool.filter.push({
          term: { aiCategory: aiCategory }
        });
      }

      if (from) {
        esQuery.bool.filter.push({
          wildcard: { from: `*${from}*` }
        });
      }

      if (to && to.length > 0) {
        esQuery.bool.filter.push({
          terms: { to: to }
        });
      }

      // Date range filter
      if (dateFrom || dateTo) {
        const dateRange: any = {};
        if (dateFrom) dateRange.gte = dateFrom;
        if (dateTo) dateRange.lte = dateTo;
        
        esQuery.bool.filter.push({
          range: { date: dateRange }
        });
      }

      // If no search criteria, return all
      if (!query && esQuery.bool.filter.length === 0) {
        esQuery.bool.must.push({ match_all: {} });
      }

      const searchBody = {
        query: esQuery,
        sort: [
          { date: { order: 'desc' as const } }
        ],
        from: fromIndex,
        size: size,
        _source: true
      };

      const response = await elasticsearchClient.search({
        index: 'emails',
        body: searchBody
      });

      const emails = response.hits.hits.map((hit: any) => ({
        ...hit._source,
        _score: hit._score
      })) as EmailDocument[];

      const total = typeof response.hits.total === 'number' ? response.hits.total : (response.hits.total as any).value;
      const totalPages = Math.ceil(total / size);

      return {
        emails,
        total,
        page,
        limit: size,
        totalPages
      };
    } catch (error) {
      logger.error('Search failed:', error);
      throw new Error('Search operation failed');
    }
  }

  public async getEmailById(id: string): Promise<EmailDocument | null> {
    // Check if Elasticsearch is available
    try {
      await elasticsearchClient.ping();
    } catch (error) {
      logger.warn('Elasticsearch not available, using memory storage');
      return memoryStorage.getEmailById(id);
    }

    try {
      const response = await elasticsearchClient.get({
        index: 'emails',
        id: id
      });

      return response._source as EmailDocument;
    } catch (error: any) {
      if (error.statusCode === 404) {
        return null;
      }
      logger.error('Failed to get email by ID:', error);
      throw new Error('Failed to retrieve email');
    }
  }

  public async getEmailsByAccount(accountId: string, limit: number = 50): Promise<EmailDocument[]> {
    // Check if Elasticsearch is available
    try {
      await elasticsearchClient.ping();
    } catch (error) {
      logger.warn('Elasticsearch not available, using memory storage');
      return memoryStorage.getEmailsByAccount(accountId, limit);
    }

    try {
      const response = await elasticsearchClient.search({
        index: 'emails',
        body: {
          query: {
            term: { accountId: accountId }
          },
          sort: [
            { date: { order: 'desc' } }
          ],
          size: limit,
          _source: true
        }
      });

      return response.hits.hits.map((hit: any) => hit._source) as EmailDocument[];
    } catch (error) {
      logger.error('Failed to get emails by account:', error);
      throw new Error('Failed to retrieve emails for account');
    }
  }

  public async getEmailsByCategory(aiCategory: string, limit: number = 50): Promise<EmailDocument[]> {
    // Check if Elasticsearch is available
    try {
      await elasticsearchClient.ping();
    } catch (error) {
      logger.warn('Elasticsearch not available, using memory storage');
      return memoryStorage.getEmailsByCategory(aiCategory, limit);
    }

    try {
      const response = await elasticsearchClient.search({
        index: 'emails',
        body: {
          query: {
            term: { aiCategory: aiCategory }
          },
          sort: [
            { date: { order: 'desc' } }
          ],
          size: limit,
          _source: true
        }
      });

      return response.hits.hits.map((hit: any) => hit._source) as EmailDocument[];
    } catch (error) {
      logger.error('Failed to get emails by category:', error);
      throw new Error('Failed to retrieve emails by category');
    }
  }

  public async getStats(): Promise<{
    totalEmails: number;
    emailsByCategory: Record<string, number>;
    emailsByAccount: Record<string, number>;
    recentActivity: number;
  }> {
    // Check if Elasticsearch is available
    try {
      await elasticsearchClient.ping();
    } catch (error) {
      logger.warn('Elasticsearch not available, using memory storage');
      return memoryStorage.getStats();
    }

    try {
      // Total emails
      const totalResponse = await elasticsearchClient.count({
        index: 'emails'
      });

      // Emails by category
      const categoryResponse = await elasticsearchClient.search({
        index: 'emails',
        body: {
          size: 0,
          aggs: {
            categories: {
              terms: {
                field: 'aiCategory',
                size: 10
              }
            }
          }
        }
      });

      // Emails by account
      const accountResponse = await elasticsearchClient.search({
        index: 'emails',
        body: {
          size: 0,
          aggs: {
            accounts: {
              terms: {
                field: 'accountId',
                size: 10
              }
            }
          }
        }
      });

      // Recent activity (last 24 hours)
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const recentResponse = await elasticsearchClient.count({
        index: 'emails',
        body: {
          query: {
            range: {
              indexedAt: {
                gte: yesterday.toISOString()
              }
            }
          }
        }
      });

      const emailsByCategory: Record<string, number> = {};
      if (categoryResponse.aggregations?.categories && 'buckets' in categoryResponse.aggregations.categories) {
        (categoryResponse.aggregations.categories as any).buckets.forEach((bucket: any) => {
          emailsByCategory[bucket.key] = bucket.doc_count;
        });
      }

      const emailsByAccount: Record<string, number> = {};
      if (accountResponse.aggregations?.accounts && 'buckets' in accountResponse.aggregations.accounts) {
        (accountResponse.aggregations.accounts as any).buckets.forEach((bucket: any) => {
          emailsByAccount[bucket.key] = bucket.doc_count;
        });
      }

      return {
        totalEmails: totalResponse.count,
        emailsByCategory,
        emailsByAccount,
        recentActivity: recentResponse.count
      };
    } catch (error) {
      logger.error('Failed to get stats:', error);
      throw new Error('Failed to retrieve statistics');
    }
  }

  public async updateEmailCategory(emailId: string, newCategory: string): Promise<boolean> {
    // Check if Elasticsearch is available
    try {
      await elasticsearchClient.ping();
    } catch (error) {
      logger.warn('Elasticsearch not available, using memory storage');
      return memoryStorage.updateEmailCategory(emailId, newCategory);
    }

    try {
      await elasticsearchClient.update({
        index: 'emails',
        id: emailId,
        body: {
          doc: {
            aiCategory: newCategory,
            updatedAt: new Date()
          }
        }
      });

      logger.info(`Email category updated: ${emailId} -> ${newCategory}`);
      return true;
    } catch (error) {
      logger.error('Failed to update email category:', error);
      return false;
    }
  }
}

export const searchService = new SearchService();
