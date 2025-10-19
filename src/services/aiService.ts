import axios from 'axios';
import { AICategoryResponse, EmbeddingResponse, SuggestedReplyResponse, ProductData } from '../types/ai';
import { EmailDocument } from '../types/email';
import { vectorStorage } from '../config/database';
import logger from '../utils/logger';

export class AIService {
  private geminiApiKey: string;
  private geminiBaseUrl = 'https://generativelanguage.googleapis.com/v1beta';

  constructor() {
    this.geminiApiKey = process.env.GEMINI_API_KEY || '';
    if (!this.geminiApiKey) {
      logger.warn('GEMINI_API_KEY not provided. AI features will be disabled.');
    }
  }

  public async categorizeEmail(email: EmailDocument): Promise<AICategoryResponse> {
    if (!this.geminiApiKey) {
      return { category: 'Uncategorized' as any };
    }

    try {
      const systemInstruction = `You are an expert email classifier. Your task is to analyze the provided email text and categorize it into one of the following labels: Interested, Meeting Booked, Not Interested, Spam, or Out of Office.

Guidelines:
- "Interested": Email shows genuine interest in your product/service, asks questions, requests demos, or shows buying intent
- "Meeting Booked": Email confirms a meeting, appointment, or call has been scheduled
- "Not Interested": Email explicitly declines, says no, or shows no interest
- "Spam": Unsolicited promotional content, irrelevant emails, or suspicious content
- "Out of Office": Auto-replies, vacation messages, or automated responses

Analyze the email content carefully and provide only the most appropriate category.`;

      const response = await axios.post(
        `${this.geminiBaseUrl}/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`,
        {
          contents: [{
            parts: [{
              text: `Email Subject: ${email.subject}\n\nEmail Body: ${email.body}`
            }]
          }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "object",
              properties: {
                category: {
                  type: "string",
                  enum: ["Interested", "Meeting Booked", "Not Interested", "Spam", "Out of Office"]
                },
                confidence: {
                  type: "number",
                  minimum: 0,
                  maximum: 1
                },
                reasoning: {
                  type: "string"
                }
              },
              required: ["category"]
            }
          },
          systemInstruction: {
            parts: [{
              text: systemInstruction
            }]
          }
        },
        {
          headers: {
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      const result = response.data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (result) {
        const parsed = JSON.parse(result);
        logger.info(`Email categorized: ${email.id} -> ${parsed.category}`);
        return parsed;
      }

      return { category: 'Uncategorized' as any };
    } catch (error) {
      logger.error('Failed to categorize email:', error);
      return { category: 'Uncategorized' as any };
    }
  }

  public async generateEmbedding(text: string): Promise<number[]> {
    if (!this.geminiApiKey) {
      throw new Error('Gemini API key not configured');
    }

    try {
      const response = await axios.post(
        `${this.geminiBaseUrl}/models/embedding-001:embedContent?key=${this.geminiApiKey}`,
        {
          content: {
            parts: [{
              text: text
            }]
          }
        },
        {
          headers: {
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      return response.data.embedding?.values || [];
    } catch (error) {
      logger.error('Failed to generate embedding:', error);
      throw error;
    }
  }

  public async suggestReply(emailId: string, email: EmailDocument): Promise<SuggestedReplyResponse> {
    if (!this.geminiApiKey) {
      return {
        reply: "I'm sorry, AI reply suggestions are not available at the moment.",
        confidence: 0,
        contextUsed: []
      };
    }

    try {
      // Generate embedding for the email
      const emailEmbedding = await this.generateEmbedding(`${email.subject} ${email.body}`);

      // Search for relevant product data using simple cosine similarity
      const searchResults = Array.from(vectorStorage.values())
        .map(item => ({
          content: item.content,
          similarity: this.cosineSimilarity(emailEmbedding, item.embedding),
          metadata: item.metadata
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 3);

      const contextUsed = searchResults.map(result => result.content);
      const contextText = contextUsed.join('\n\n');

      const systemInstruction = `You are a helpful assistant that writes professional, relevant email replies. Use the provided context about your product/service to craft appropriate responses. Be concise, professional, and helpful.`;

      const response = await axios.post(
        `${this.geminiBaseUrl}/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`,
        {
          contents: [{
            parts: [{
              text: `Context about our product/service:
${contextText}

Original Email:
Subject: ${email.subject}
From: ${email.from}
Body: ${email.body}

Please draft a professional and helpful reply based on the context provided.`
            }]
          }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "object",
              properties: {
                reply: {
                  type: "string"
                },
                confidence: {
                  type: "number",
                  minimum: 0,
                  maximum: 1
                }
              },
              required: ["reply", "confidence"]
            }
          },
          systemInstruction: {
            parts: [{
              text: systemInstruction
            }]
          }
        },
        {
          headers: {
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      const result = response.data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (result) {
        const parsed = JSON.parse(result);
        return {
          reply: parsed.reply,
          confidence: parsed.confidence || 0.8,
          contextUsed
        };
      }

      return {
        reply: "I'm sorry, I couldn't generate a reply suggestion at this time.",
        confidence: 0,
        contextUsed: []
      };
    } catch (error) {
      logger.error('Failed to suggest reply:', error);
      return {
        reply: "I'm sorry, I couldn't generate a reply suggestion at this time.",
        confidence: 0,
        contextUsed: []
      };
    }
  }

  public async storeProductData(productData: ProductData): Promise<void> {
    try {
      const embedding = await this.generateEmbedding(productData.content);
      
      vectorStorage.set(productData.id, {
        embedding,
        content: productData.content,
        metadata: {
          title: productData.title,
          category: productData.category,
          ...productData.metadata
        }
      });

      logger.info(`Product data stored: ${productData.id}`);
    } catch (error) {
      logger.error('Failed to store product data:', error);
      throw error;
    }
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  public async initializeProductData(): Promise<void> {
    if (!this.geminiApiKey) {
      logger.info('Gemini API key not configured. Skipping product data initialization.');
      return;
    }

    const sampleProductData: ProductData[] = [
      {
        id: 'meeting-link',
        title: 'Meeting Booking Link',
        content: 'You can schedule a meeting with us using this link: https://calendly.com/your-company/demo. We offer 30-minute demo sessions to show you how our product can help your business.',
        category: 'meeting',
        metadata: { type: 'booking' }
      },
      {
        id: 'pricing-info',
        title: 'Pricing Information',
        content: 'Our pricing starts at $99/month for the basic plan, $199/month for the professional plan, and $399/month for the enterprise plan. All plans include 24/7 support and a 30-day free trial.',
        category: 'pricing',
        metadata: { type: 'pricing' }
      },
      {
        id: 'product-features',
        title: 'Key Product Features',
        content: 'Our platform offers real-time email synchronization, AI-powered categorization, intelligent search, and automated response suggestions. It integrates with popular email providers and provides detailed analytics.',
        category: 'features',
        metadata: { type: 'features' }
      },
      {
        id: 'support-info',
        title: 'Support Information',
        content: 'We provide 24/7 customer support via email, chat, and phone. Our support team is available to help you with any questions or issues. You can reach us at support@yourcompany.com or call us at +1-800-123-4567.',
        category: 'support',
        metadata: { type: 'support' }
      }
    ];

    for (const data of sampleProductData) {
      try {
        await this.storeProductData(data);
      } catch (error) {
        logger.error(`Failed to store product data ${data.id}:`, error);
      }
    }

    logger.info('Product data initialization completed');
  }
}

export const aiService = new AIService();
