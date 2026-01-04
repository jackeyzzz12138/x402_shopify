# x402 Shopify Commerce Platform

A production-ready platform enabling AI agents to autonomously discover, purchase, and track orders from Shopify stores using cryptocurrency payments via the x402 protocol.

## Architecture Overview

- **Shopify Integration Layer**: OAuth, webhooks, product sync
- **MCP Server**: Model Context Protocol for AI agent interactions
- **x402 Payment Engine**: Multi-chain blockchain payment processing
- **Order Processing Pipeline**: Automated order creation and fulfillment
- **AI Agent SDK**: Client libraries (Python, TypeScript, Go)
- **Dashboard**: Real-time merchant monitoring and analytics

## Tech Stack

- **Backend**: Node.js/TypeScript (NestJS)
- **Database**: PostgreSQL with read replicas
- **Cache**: Redis cluster
- **Message Queue**: RabbitMQ
- **Blockchain**: ethers.js, web3.js
- **Frontend**: Next.js, React, TailwindCSS
- **Infrastructure**: Docker, Kubernetes, Terraform

## Project Structure

```
.
├── backend/              # Main API server
│   ├── src/
│   │   ├── shopify/     # Shopify integration
│   │   ├── mcp/         # MCP server implementation
│   │   ├── payment/     # x402 payment engine
│   │   ├── orders/      # Order processing
│   │   ├── webhooks/    # Webhook handlers
│   │   └── common/      # Shared utilities
│   └── test/
├── frontend/            # Merchant dashboard
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── lib/
├── sdks/               # Client SDKs
│   ├── python/         # Python SDK
│   ├── typescript/     # TypeScript SDK
│   └── go/            # Go SDK
├── contracts/         # Smart contracts
│   └── X402PaymentProcessor.sol
├── infra/            # Infrastructure as code
│   ├── terraform/
│   ├── k8s/
│   └── docker/
└── docs/             # API documentation
```

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+
- RabbitMQ 3.12+
- Docker & Docker Compose

### Installation

```bash
# Clone repository
git clone https://github.com/yourusername/x402-shopify.git
cd x402-shopify

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your configuration

# Start services with Docker Compose
docker-compose up -d

# Run database migrations
npm run migrate

# Start development server
npm run dev
```

## Development

```bash
# Backend development
cd backend
npm run dev

# Frontend development
cd frontend
npm run dev

# Run tests
npm run test

# Lint code
npm run lint

# Build for production
npm run build
```

## Environment Variables

See `.env.example` for all required environment variables:

- Shopify API credentials
- Database connection strings
- Redis configuration
- Blockchain RPC endpoints
- Wallet private keys (encrypted)
- JWT secrets

## API Documentation

- REST API: http://localhost:3000/api/docs (Swagger)
- MCP Server: http://localhost:3001/mcp/docs
- WebSocket: ws://localhost:3000/ws

## Security

- TLS 1.3 for all external communications
- AES-256 encryption for sensitive data
- HMAC verification for webhooks
- Rate limiting on all endpoints
- Multi-signature wallet for large transactions

## Deployment

```bash
# Build Docker images
docker build -t x402-backend ./backend
docker build -t x402-frontend ./frontend

# Deploy to Kubernetes
kubectl apply -f infra/k8s/

# Or use Terraform
cd infra/terraform
terraform init
terraform apply
```

## License

MIT License - see LICENSE file for details

## Support

- Documentation: https://docs.x402.com
- Discord: https://discord.gg/x402
- Email: support@x402.com
