import { EmailDocument, SearchFilters, SearchResult } from '../types/email';
import logger from '../utils/logger';

class MemoryStorage {
  private emails: Map<string, EmailDocument> = new Map();
  private stats = {
    totalEmails: 0,
    emailsByCategory: {} as Record<string, number>,
    emailsByAccount: {} as Record<string, number>,
    recentActivity: 0
  };

  public async indexEmail(email: EmailDocument): Promise<void> {
    try {
      this.emails.set(email.id, email);
      this.updateStats();
      logger.info(`Email indexed in memory: ${email.id}`);
    } catch (error) {
      logger.error('Failed to index email in memory:', error);
    }
  }

  public async searchEmails(filters: SearchFilters): Promise<SearchResult> {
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

      let results = Array.from(this.emails.values());

      // Apply filters
      if (query) {
        const searchTerm = query.toLowerCase();
        results = results.filter(email => 
          email.subject.toLowerCase().includes(searchTerm) ||
          email.body.toLowerCase().includes(searchTerm) ||
          email.from.toLowerCase().includes(searchTerm) ||
          email.to.some(addr => addr.toLowerCase().includes(searchTerm))
        );
      }

      if (accountId) {
        results = results.filter(email => email.accountId === accountId);
      }

      if (folder) {
        results = results.filter(email => email.folder === folder);
      }

      if (aiCategory) {
        results = results.filter(email => email.aiCategory === aiCategory);
      }

      if (from) {
        results = results.filter(email => email.from.toLowerCase().includes(from.toLowerCase()));
      }

      if (to) {
        results = results.filter(email => 
          email.to.some((emailTo: string) => emailTo.toLowerCase().includes(to.toLowerCase()))
        );
      }

      if (dateFrom) {
        const fromDate = new Date(dateFrom);
        results = results.filter(email => email.date >= fromDate);
      }

      if (dateTo) {
        const toDate = new Date(dateTo);
        results = results.filter(email => email.date <= toDate);
      }

      // Sort by date (newest first)
      results.sort((a, b) => b.date.getTime() - a.date.getTime());

      // Pagination
      const fromIndex = (page - 1) * limit;
      const paginatedResults = results.slice(fromIndex, fromIndex + limit);
      const totalPages = Math.ceil(results.length / limit);

      return {
        emails: paginatedResults,
        total: results.length,
        page,
        limit,
        totalPages
      };
    } catch (error) {
      logger.error('Memory search failed:', error);
      throw new Error('Search operation failed');
    }
  }

  public async getEmailById(id: string): Promise<EmailDocument | null> {
    return this.emails.get(id) || null;
  }

  public async getEmailsByAccount(accountId: string, limit: number = 50): Promise<EmailDocument[]> {
    const results = Array.from(this.emails.values())
      .filter(email => email.accountId === accountId)
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, limit);
    
    return results;
  }

  public async getEmailsByCategory(aiCategory: string, limit: number = 50): Promise<EmailDocument[]> {
    const results = Array.from(this.emails.values())
      .filter(email => email.aiCategory === aiCategory)
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, limit);
    
    return results;
  }

  public async getStats(): Promise<{
    totalEmails: number;
    emailsByCategory: Record<string, number>;
    emailsByAccount: Record<string, number>;
    recentActivity: number;
  }> {
    this.updateStats();
    return this.stats;
  }

  public async updateEmailCategory(emailId: string, newCategory: string): Promise<boolean> {
    try {
      const email = this.emails.get(emailId);
      if (email) {
        email.aiCategory = newCategory as any;
        this.emails.set(emailId, email);
        this.updateStats();
        logger.info(`Email category updated: ${emailId} -> ${newCategory}`);
        return true;
      }
      return false;
    } catch (error) {
      logger.error('Failed to update email category:', error);
      return false;
    }
  }

  private updateStats(): void {
    const emails = Array.from(this.emails.values());
    
    this.stats.totalEmails = emails.length;
    
    // Count by category
    this.stats.emailsByCategory = {};
    emails.forEach(email => {
      this.stats.emailsByCategory[email.aiCategory] = (this.stats.emailsByCategory[email.aiCategory] || 0) + 1;
    });
    
    // Count by account
    this.stats.emailsByAccount = {};
    emails.forEach(email => {
      this.stats.emailsByAccount[email.accountId] = (this.stats.emailsByAccount[email.accountId] || 0) + 1;
    });
    
    // Recent activity (last 24 hours)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    this.stats.recentActivity = emails.filter(email => email.indexedAt >= yesterday).length;
  }
}

export const memoryStorage = new MemoryStorage();
