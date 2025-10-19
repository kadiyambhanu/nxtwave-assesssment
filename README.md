# ReachInbox AI Email Onebox

A real-time AI-powered email management system that provides intelligent categorization, search, and automated response suggestions using IMAP IDLE, Elasticsearch, and Gemini AI.

## 🚀 Features

- **Real-time Email Sync**: Uses IMAP IDLE for real-time email synchronization (no polling)
- **AI-Powered Categorization**: Automatically categorizes emails using Gemini AI into:
  - Interested
  - Meeting Booked
  - Not Interested
  - Spam
  - Out of Office
- **Intelligent Search**: Full-text search powered by Elasticsearch
- **RAG-Powered Reply Suggestions**: Context-aware email reply suggestions using vector embeddings
- **Webhook Integration**: Slack notifications and external webhook triggers for interested emails
- **Modern Web Interface**: Clean, responsive UI for email management

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   IMAP IDLE     │    │  Elasticsearch  │    │   Qdrant Vector │
│   Service       │───▶│   (Search)      │    │   Database      │
│                 │    │                 │    │   (RAG)         │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   AI Service    │    │   Search API    │    │   Webhook       │
│   (Gemini)      │    │   (Express)     │    │   Service       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Frontend Interface                          │
└─────────────────────────────────────────────────────────────────┘
```

## 📋 Prerequisites

- Node.js 18+ and npm
- Docker and Docker Compose
- Gmail/IMAP email accounts with app passwords
- Gemini API key

## 🛠️ Installation

### 1. Clone and Setup

```bash
git clone <repository-url>
cd reachinbox-onebox
npm install
```

### 2. Environment Configuration

Copy the example environment file and configure your settings:

```bash
cp env.example .env
```

Edit `.env` with your configuration:

```env
# IMAP Configuration
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
IMAP_SECURE=true

# Email Accounts (comma-separated)
EMAIL_ACCOUNTS=user1@gmail.com,user2@gmail.com
EMAIL_PASSWORDS=app_password1,app_password2

# Elasticsearch
ELASTICSEARCH_URL=http://localhost:9200

# Qdrant Vector Database
QDRANT_URL=http://localhost:6333

# Gemini API
GEMINI_API_KEY=your_gemini_api_key_here

# Slack Integration
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK

# Generic Webhook
WEBHOOK_SITE_URL=https://webhook.site/your-unique-url

# Server Configuration
PORT=3000
NODE_ENV=development
```

### 3. Start Infrastructure Services

```bash
# Start Elasticsearch and Qdrant
docker-compose up -d

# Verify services are running
curl http://localhost:9200  # Elasticsearch
curl http://localhost:6333  # Qdrant
```

### 4. Build and Start Application

```bash
# Build TypeScript
npm run build

# Start the application
npm start

# Or for development
npm run dev
```

## 🔧 Configuration

### Gmail Setup

1. Enable 2-Factor Authentication on your Gmail account
2. Generate an App Password:
   - Go to Google Account settings
   - Security → 2-Step Verification → App passwords
   - Generate a password for "Mail"
3. Use the app password in your `.env` file

### Gemini API Setup

1. Visit [Google AI Studio](https://aistudio.google.com/)
2. Create a new API key
3. Add the key to your `.env` file

### Slack Integration (Optional)

1. Create a Slack app in your workspace
2. Enable Incoming Webhooks
3. Create a webhook URL
4. Add the URL to your `.env` file

## 📖 API Endpoints

### Email Management

- `GET /api/emails` - Search and filter emails
- `GET /api/emails/:id` - Get specific email
- `POST /api/emails/:id/suggest-reply` - Generate AI reply suggestion
- `PUT /api/emails/:id/category` - Update email category

### Account Management

- `GET /api/accounts` - List configured accounts
- `GET /api/accounts/:id/status` - Get account connection status

### Statistics

- `GET /api/stats` - Get system statistics
- `POST /api/stats/test-webhooks` - Test webhook connections

## 🔍 Search Parameters

The `/api/emails` endpoint supports the following query parameters:

- `q` - Search query (searches subject, body, from, to)
- `account` - Filter by account ID
- `folder` - Filter by folder (INBOX, Sent, etc.)
- `category` - Filter by AI category
- `from` - Filter by sender
- `to` - Filter by recipient
- `dateFrom` - Filter by date (ISO format)
- `dateTo` - Filter by date (ISO format)
- `page` - Page number (default: 1)
- `limit` - Results per page (default: 20, max: 100)

## 🤖 AI Features

### Email Categorization

The system automatically categorizes incoming emails using Gemini AI with the following categories:

- **Interested**: Shows genuine interest in your product/service
- **Meeting Booked**: Confirms scheduled meetings or appointments
- **Not Interested**: Explicitly declines or shows no interest
- **Spam**: Unsolicited promotional content
- **Out of Office**: Auto-replies and vacation messages

### Reply Suggestions

The RAG (Retrieval-Augmented Generation) system:

1. Generates embeddings for incoming emails
2. Searches vector database for relevant product information
3. Uses retrieved context to generate contextual reply suggestions
4. Provides confidence scores for suggestions

## 🔄 Real-time Synchronization

The system uses IMAP IDLE for real-time email synchronization:

- **No Polling**: Uses IMAP IDLE command for instant notifications
- **Connection Management**: Automatic reconnection and maintenance
- **Initial Sync**: Fetches last 30 days of emails on first connection
- **Error Handling**: Graceful handling of connection issues

## 📊 Monitoring

### Health Check

```bash
curl http://localhost:3000/health
```

### Statistics

```bash
curl http://localhost:3000/api/stats
```

### Webhook Testing

```bash
curl -X POST http://localhost:3000/api/stats/test-webhooks
```

## 🐳 Docker Services

### Elasticsearch
- **Port**: 9200
- **Purpose**: Full-text search and email indexing
- **Health**: `curl http://localhost:9200`

### Qdrant
- **Port**: 6333 (REST API), 6334 (gRPC)
- **Purpose**: Vector database for RAG functionality
- **Health**: `curl http://localhost:6333`

## 🚨 Troubleshooting

### Common Issues

1. **IMAP Connection Failed**
   - Verify email credentials and app passwords
   - Check IMAP settings in `.env`
   - Ensure 2FA is enabled for Gmail accounts

2. **Elasticsearch Connection Failed**
   - Ensure Docker containers are running: `docker-compose ps`
   - Check Elasticsearch health: `curl http://localhost:9200`
   - Restart services: `docker-compose restart`

3. **AI Categorization Not Working**
   - Verify Gemini API key is valid
   - Check API quota and billing
   - Review logs for API errors

4. **Webhook Not Triggering**
   - Test webhook URLs manually
   - Check Slack webhook configuration
   - Verify webhook.site URL is active

### Logs

Application logs are stored in:
- `logs/combined.log` - All logs
- `logs/error.log` - Error logs only

## 🔒 Security Considerations

- Store sensitive credentials in environment variables
- Use app passwords instead of main passwords
- Enable HTTPS in production
- Implement rate limiting for API endpoints
- Regular security updates for dependencies

## 🚀 Production Deployment

### Environment Variables

```env
NODE_ENV=production
PORT=3000
ELASTICSEARCH_URL=http://elasticsearch:9200
QDRANT_URL=http://qdrant:6333
```

### Docker Compose for Production

```yaml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
    depends_on:
      - elasticsearch
      - qdrant
  
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:7.17.1
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
    volumes:
      - esdata:/usr/share/elasticsearch/data
  
  qdrant:
    image: qdrant/qdrant
    volumes:
      - qdrant_storage:/qdrant/storage

volumes:
  esdata:
  qdrant_storage:
```

## 📈 Performance Optimization

- **Elasticsearch**: Tune JVM heap size based on available memory
- **Qdrant**: Optimize vector dimensions and collection settings
- **IMAP**: Implement connection pooling for multiple accounts
- **AI**: Cache embeddings and implement request batching

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For issues and questions:
1. Check the troubleshooting section
2. Review application logs
3. Create an issue with detailed information
4. Include relevant log excerpts and configuration

---

**Note**: This is a demonstration project. For production use, implement additional security measures, monitoring, and error handling as needed.
