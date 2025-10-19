export interface EmailDocument {
  id: string; // Unique message ID
  accountId: string;
  folder: string; // INBOX, Sent, etc.
  subject: string;
  body: string; // Plain text content
  from: string;
  to: string[];
  date: Date;
  aiCategory: 'Interested' | 'Meeting Booked' | 'Not Interested' | 'Spam' | 'Out of Office' | 'Uncategorized';
  // Elasticsearch metadata
  indexedAt: Date;
  // Additional fields for RAG
  threadId?: string;
  inReplyTo?: string;
  references?: string[];
}

export interface EmailAccount {
  id: string;
  email: string;
  password: string;
  host: string;
  port: number;
  secure: boolean;
}

export interface SearchFilters {
  query?: string;
  accountId?: string;
  folder?: string;
  aiCategory?: string;
  from?: string;
  to?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface SearchResult {
  emails: EmailDocument[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface IMAPConnection {
  accountId: string;
  connection: any;
  isConnected: boolean;
  lastActivity: Date;
}
