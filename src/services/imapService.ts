// @ts-ignore
import Imap from 'imap';
import { simpleParser } from 'mailparser';
import { EmailDocument, EmailAccount, IMAPConnection } from '../types/email';
import { elasticsearchClient } from '../config/database';
import { memoryStorage } from './memoryStorage';
import { aiService } from './aiService';
import { webhookService } from './webhookService';
import logger from '../utils/logger';

export class IMAPService {
  private connections: Map<string, IMAPConnection> = new Map();
  private accounts: EmailAccount[] = [];
  private isRunning = false;

  constructor() {
    this.loadAccounts();
  }

  private loadAccounts(): void {
    const emailAccounts = process.env.EMAIL_ACCOUNTS?.split(',') || [];
    const emailPasswords = process.env.EMAIL_PASSWORDS?.split(',') || [];
    
    this.accounts = emailAccounts.map((email, index) => ({
      id: email,
      email,
      password: emailPasswords[index] || '',
      host: process.env.IMAP_HOST || 'imap.gmail.com',
      port: parseInt(process.env.IMAP_PORT || '993'),
      secure: process.env.IMAP_SECURE === 'true'
    }));
  }

  public async start(): Promise<void> {
    if (this.isRunning) {
      logger.warn('IMAP service is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Starting IMAP service...');

    for (const account of this.accounts) {
      await this.connectAccount(account);
    }

    // Start connection maintenance
    this.startConnectionMaintenance();
  }

  private async connectAccount(account: EmailAccount): Promise<void> {
    try {
      const imap = new Imap({
        user: account.email,
        password: account.password,
        host: account.host,
        port: account.port,
        tls: account.secure,
        tlsOptions: { rejectUnauthorized: false }
      });

      imap.once('ready', () => {
        logger.info(`Connected to IMAP for ${account.email}`);
        this.connections.set(account.id, {
          accountId: account.id,
          connection: imap,
          isConnected: true,
          lastActivity: new Date()
        });

        // Perform initial sync
        this.performInitialSync(account.id);
        
        // Start IDLE mode
        this.startIdleMode(account.id);
      });

      imap.once('error', (err: Error) => {
        logger.error(`IMAP connection error for ${account.email}:`, err);
        this.connections.delete(account.id);
      });

      imap.once('end', () => {
        logger.warn(`IMAP connection ended for ${account.email}`);
        this.connections.delete(account.id);
      });

      imap.connect();
    } catch (error) {
      logger.error(`Failed to connect to IMAP for ${account.email}:`, error);
    }
  }

  private async performInitialSync(accountId: string): Promise<void> {
    const connection = this.connections.get(accountId);
    if (!connection || !connection.isConnected) return;

    try {
      const imap = connection.connection;
      
      // Open INBOX
      imap.openBox('INBOX', false, (err: Error, box: any) => {
        if (err) {
          logger.error(`Failed to open INBOX for ${accountId}:`, err);
          return;
        }

        // Search for emails from the last 30 days
        const since = new Date();
        since.setDate(since.getDate() - 30);

        imap.search(['SINCE', since], (err: Error, results: number[]) => {
          if (err) {
            logger.error(`Search failed for ${accountId}:`, err);
            return;
          }

          if (results.length === 0) {
            logger.info(`No emails found for ${accountId}`);
            return;
          }

          logger.info(`Found ${results.length} emails for initial sync for ${accountId}`);

          // Fetch email data
          const fetch = imap.fetch(results, { bodies: '', struct: true });
          
          fetch.on('message', (msg: any, seqno: number) => {
            let buffer = '';
            
            msg.on('body', (stream: any, info: any) => {
              stream.on('data', (chunk: Buffer) => {
                buffer += chunk.toString('utf8');
              });
            });

            msg.once('end', async () => {
              try {
                const parsed = await simpleParser(buffer);
                const emailDoc = await this.parseEmailToDocument(parsed, accountId, 'INBOX');
                await this.indexEmail(emailDoc);
              } catch (error) {
                logger.error(`Failed to parse email ${seqno} for ${accountId}:`, error);
              }
            });
          });

          fetch.once('error', (err: Error) => {
            logger.error(`Fetch error for ${accountId}:`, err);
          });

          fetch.once('end', () => {
            logger.info(`Initial sync completed for ${accountId}`);
          });
        });
      });
    } catch (error) {
      logger.error(`Initial sync failed for ${accountId}:`, error);
    }
  }

  private startIdleMode(accountId: string): void {
    const connection = this.connections.get(accountId);
    if (!connection || !connection.isConnected) return;

    const imap = connection.connection;

    // Listen for new emails
    imap.on('mail', async (numNewMsgs: number) => {
      logger.info(`New mail detected for ${accountId}: ${numNewMsgs} messages`);
      await this.handleNewEmails(accountId, numNewMsgs);
    });

    // Start IDLE
    imap.idle();
    logger.info(`IDLE mode started for ${accountId}`);
  }

  private async handleNewEmails(accountId: string, numNewMsgs: number): Promise<void> {
    const connection = this.connections.get(accountId);
    if (!connection || !connection.isConnected) return;

    try {
      const imap = connection.connection;
      
      // Get the latest emails
      imap.search(['UNSEEN'], (err: Error, results: number[]) => {
        if (err) {
          logger.error(`Search failed for new emails in ${accountId}:`, err);
          return;
        }

        if (results.length === 0) return;

        // Fetch the latest emails
        const fetch = imap.fetch(results.slice(-numNewMsgs), { bodies: '', struct: true });
        
        fetch.on('message', (msg: any, seqno: number) => {
          let buffer = '';
          
          msg.on('body', (stream: any, info: any) => {
            stream.on('data', (chunk: Buffer) => {
              buffer += chunk.toString('utf8');
            });
          });

          msg.once('end', async () => {
            try {
              const parsed = await simpleParser(buffer);
              const emailDoc = await this.parseEmailToDocument(parsed, accountId, 'INBOX');
              await this.indexEmail(emailDoc);
            } catch (error) {
              logger.error(`Failed to parse new email ${seqno} for ${accountId}:`, error);
            }
          });
        });

        fetch.once('error', (err: Error) => {
          logger.error(`Fetch error for new emails in ${accountId}:`, err);
        });
      });
    } catch (error) {
      logger.error(`Failed to handle new emails for ${accountId}:`, error);
    }
  }

  private async parseEmailToDocument(parsed: any, accountId: string, folder: string): Promise<EmailDocument> {
    return {
      id: parsed.messageId || `${Date.now()}-${Math.random()}`,
      accountId,
      folder,
      subject: parsed.subject || 'No Subject',
      body: parsed.text || parsed.html || '',
      from: parsed.from?.text || parsed.from?.value?.[0]?.address || 'Unknown',
      to: parsed.to?.value?.map((addr: any) => addr.address) || [],
      date: parsed.date || new Date(),
      aiCategory: 'Uncategorized',
      indexedAt: new Date(),
      threadId: parsed.inReplyTo,
      inReplyTo: parsed.inReplyTo,
      references: parsed.references || []
    };
  }

  private async indexEmail(emailDoc: EmailDocument): Promise<void> {
    try {
      // Categorize with AI
      const aiCategory = await aiService.categorizeEmail(emailDoc);
      emailDoc.aiCategory = aiCategory.category;

      // Check if Elasticsearch is available
      try {
        await elasticsearchClient.ping();
        // Index in Elasticsearch
        await elasticsearchClient.index({
          index: 'emails',
          id: emailDoc.id,
          body: emailDoc
        });
        logger.info(`Email indexed in Elasticsearch: ${emailDoc.id} - Category: ${emailDoc.aiCategory}`);
      } catch (error) {
        // Fallback to memory storage
        await memoryStorage.indexEmail(emailDoc);
        logger.info(`Email indexed in memory: ${emailDoc.id} - Category: ${emailDoc.aiCategory}`);
      }

      // Trigger webhooks if interested
      if (aiCategory.category === 'Interested') {
        await webhookService.triggerInterestedEmail(emailDoc);
      }
    } catch (error) {
      logger.error('Failed to index email:', error);
    }
  }

  private startConnectionMaintenance(): void {
    setInterval(() => {
      this.connections.forEach((connection, accountId) => {
        if (!connection.isConnected) {
          logger.warn(`Reconnecting ${accountId}...`);
          const account = this.accounts.find(acc => acc.id === accountId);
          if (account) {
            this.connectAccount(account);
          }
        } else {
          // Update last activity
          connection.lastActivity = new Date();
        }
      });
    }, 29 * 60 * 1000); // 29 minutes
  }

  public async stop(): Promise<void> {
    this.isRunning = false;
    
    this.connections.forEach((connection) => {
      if (connection.isConnected) {
        connection.connection.end();
      }
    });
    
    this.connections.clear();
    logger.info('IMAP service stopped');
  }

  public getConnections(): Map<string, IMAPConnection> {
    return this.connections;
  }
}

export const imapService = new IMAPService();
