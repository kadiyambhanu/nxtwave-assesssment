export interface AICategoryResponse {
  category: 'Interested' | 'Meeting Booked' | 'Not Interested' | 'Spam' | 'Out of Office';
  confidence?: number;
  reasoning?: string;
}

export interface EmbeddingResponse {
  embedding: number[];
}

export interface SuggestedReplyRequest {
  emailId: string;
  context?: string;
}

export interface SuggestedReplyResponse {
  reply: string;
  confidence: number;
  contextUsed: string[];
}

export interface ProductData {
  id: string;
  title: string;
  content: string;
  embedding?: number[];
  category: string;
  metadata?: Record<string, any>;
}
