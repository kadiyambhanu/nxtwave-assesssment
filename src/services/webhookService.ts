import axios from 'axios';
import { EmailDocument } from '../types/email';
import logger from '../utils/logger';

export class WebhookService {
  private slackWebhookUrl: string;
  private genericWebhookUrl: string;

  constructor() {
    this.slackWebhookUrl = process.env.SLACK_WEBHOOK_URL || '';
    this.genericWebhookUrl = process.env.WEBHOOK_SITE_URL || '';
  }

  public async triggerInterestedEmail(email: EmailDocument): Promise<void> {
    try {
      // Send Slack notification
      if (this.slackWebhookUrl) {
        await this.sendSlackNotification(email);
      }

      // Send generic webhook
      if (this.genericWebhookUrl) {
        await this.sendGenericWebhook(email);
      }

      logger.info(`Webhooks triggered for interested email: ${email.id}`);
    } catch (error) {
      logger.error('Failed to trigger webhooks:', error);
    }
  }

  private async sendSlackNotification(email: EmailDocument): Promise<void> {
    try {
      const slackMessage = {
        text: "🎯 New Interested Lead Detected!",
        attachments: [
          {
            color: "good",
            fields: [
              {
                title: "From",
                value: email.from,
                short: true
              },
              {
                title: "Subject",
                value: email.subject,
                short: true
              },
              {
                title: "Account",
                value: email.accountId,
                short: true
              },
              {
                title: "Date",
                value: email.date.toISOString(),
                short: true
              },
              {
                title: "Email Preview",
                value: email.body.substring(0, 200) + (email.body.length > 200 ? '...' : ''),
                short: false
              }
            ],
            footer: "ReachInbox AI Email Onebox",
            ts: Math.floor(Date.now() / 1000)
          }
        ]
      };

      await axios.post(this.slackWebhookUrl, slackMessage, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      logger.info('Slack notification sent successfully');
    } catch (error) {
      logger.error('Failed to send Slack notification:', error);
    }
  }

  private async sendGenericWebhook(email: EmailDocument): Promise<void> {
    try {
      const webhookPayload = {
        event: 'InterestedLead',
        timestamp: new Date().toISOString(),
        email: {
          id: email.id,
          accountId: email.accountId,
          folder: email.folder,
          subject: email.subject,
          from: email.from,
          to: email.to,
          date: email.date.toISOString(),
          aiCategory: email.aiCategory,
          body: email.body,
          threadId: email.threadId,
          inReplyTo: email.inReplyTo,
          references: email.references
        },
        metadata: {
          source: 'reachinbox-onebox',
          version: '1.0.0'
        }
      };

      await axios.post(this.genericWebhookUrl, webhookPayload, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      logger.info('Generic webhook sent successfully');
    } catch (error) {
      logger.error('Failed to send generic webhook:', error);
    }
  }

  public async testWebhooks(): Promise<{ slack: boolean; generic: boolean }> {
    const results = { slack: false, generic: false };

    // Test Slack webhook
    if (this.slackWebhookUrl) {
      try {
        const testMessage = {
          text: "🧪 Webhook Test - ReachInbox AI Email Onebox",
          attachments: [
            {
              color: "warning",
              fields: [
                {
                  title: "Status",
                  value: "Webhook test successful",
                  short: true
                },
                {
                  title: "Timestamp",
                  value: new Date().toISOString(),
                  short: true
                }
              ]
            }
          ]
        };

        await axios.post(this.slackWebhookUrl, testMessage, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 5000
        });
        results.slack = true;
      } catch (error) {
        logger.error('Slack webhook test failed:', error);
      }
    }

    // Test generic webhook
    if (this.genericWebhookUrl) {
      try {
        const testPayload = {
          event: 'WebhookTest',
          timestamp: new Date().toISOString(),
          message: 'This is a test webhook from ReachInbox AI Email Onebox',
          metadata: {
            source: 'reachinbox-onebox',
            version: '1.0.0'
          }
        };

        await axios.post(this.genericWebhookUrl, testPayload, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 5000
        });
        results.generic = true;
      } catch (error) {
        logger.error('Generic webhook test failed:', error);
      }
    }

    return results;
  }
}

export const webhookService = new WebhookService();
