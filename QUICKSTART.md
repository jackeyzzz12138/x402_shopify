# Quick Start Guide

## Prerequisites

- Node.js 20+ 
- Python 3.9+
- Docker & Docker Compose
- PostgreSQL (via Docker)
- Redis (via Docker)

## Installation

### 1. Clone and Install

```bash
# Make scripts executable
chmod +x build.sh dev.sh

# Run build script
./build.sh
```

### 2. Configure Environment

```bash
# Copy and edit environment variables
cp backend/.env.example backend/.env

# Edit backend/.env with your:
# - Shopify API credentials
# - Blockchain RPC endpoints (Alchemy/Infura)
# - Wallet private keys (USE TEST KEYS ONLY IN DEVELOPMENT!)
# - Database credentials
```

### 3. Start Development Server

```bash
./dev.sh
```

This will start:
- Backend API on http://localhost:3000
- Frontend Dashboard on http://localhost:3001
- PostgreSQL on localhost:5432
- Redis on localhost:6379
- RabbitMQ on localhost:5672

## Access Points

- **API Documentation**: http://localhost:3000/api/docs (Swagger UI)
- **Frontend Dashboard**: http://localhost:3001
- **RabbitMQ Management**: http://localhost:15672 (guest/guest)

## Testing the Platform

### 1. Connect a Shopify Store

```bash
curl -X GET "http://localhost:3000/api/v1/shopify/auth?shop=your-store.myshopify.com"
# Follow the OAuth flow in your browser
```

### 2. Test AI Agent Purchase (Python)

```python
import asyncio
from x402_shopify import Agent, ShopifyStore

async def main():
    # Initialize agent
    agent = Agent(
        identifier="test-agent-v1",
        wallet_address="0xYourWalletAddress",
        private_key="0xYourPrivateKey"  # USE TEST KEY ONLY!
    )
    
    # Connect to store
    store = ShopifyStore(
        mcp_endpoint="ws://localhost:3002/mcp",
        store_id="your_store_id"
    )
    
    await store.connect()
    
    # Search products
    products = await store.search("office supplies")
    print(f"Found {len(products)} products")
    
    # Calculate total
    items = [{"product_id": products[0].id, "quantity": 5}]
    total = await store.calculate_total(items, shipping_address={
        "address1": "123 Main St",
        "city": "San Francisco",
        "province": "CA",
        "country": "US",
        "zip": "94102"
    })
    print(f"Total: ${total['total']}")
    
    # Initiate purchase
    payment_request = await store.initiate_purchase(
        items=items,
        shipping_address={...},
        agent_identifier=agent.identifier
    )
    print(f"Payment address: {payment_request.payment.payment_address}")
    
    # Execute payment
    tx_hash = await agent.pay(payment_request)
    print(f"Payment sent: {tx_hash}")
    
    # Wait for order creation
    order = await store.wait_for_order(payment_request.request_id)
    print(f"Order created: {order.shopify_order_id}")
    
    await store.disconnect()

asyncio.run(main())
```

## API Endpoints

### Stores
- `GET /api/v1/shopify/auth?shop={shop}` - Start OAuth
- `GET /api/v1/shopify/callback` - OAuth callback
- `POST /api/v1/shopify/stores/:id/sync` - Sync products

### Products
- `GET /api/v1/products` - List products
- `GET /api/v1/products/:id` - Get product
- `GET /api/v1/products/ai-enabled` - AI-enabled products

### Orders
- `POST /api/v1/orders/initiate` - Create order
- `GET /api/v1/orders/:id` - Get order status

### Payments
- `POST /api/v1/payments/verify` - Verify payment
- `GET /api/v1/payments/:id/status` - Payment status

### Refunds
- `POST /api/v1/refunds/create` - Process refund
- `GET /api/v1/refunds/orders/:id/status` - Refund status

## Development Workflow

### Backend Development

```bash
cd backend

# Run in dev mode with hot reload
npm run dev

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate migration
npm run migrate:generate -- -n MigrationName

# Run migration
npm run migrate

# Lint code
npm run lint

# Build for production
npm run build
```

### Frontend Development

```bash
cd frontend

# Run dev server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

### Python SDK Development

```bash
cd sdks/python

# Install in editable mode
pip install -e .

# Run tests
pytest

# Type checking
mypy x402_shopify

# Format code
black x402_shopify
```

## Troubleshooting

### Database Connection Error

```bash
# Check if PostgreSQL is running
docker-compose ps

# Restart PostgreSQL
docker-compose restart postgres

# Check logs
docker-compose logs postgres
```

### Blockchain Connection Error

```bash
# Verify RPC endpoints in .env
# Test Ethereum connection:
curl -X POST https://eth-mainnet.g.alchemy.com/v2/YOUR-KEY \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'
```

### Shopify API Error

```bash
# Verify Shopify credentials in .env
# Check Shopify Partner Dashboard for API keys
# Ensure webhook URLs are configured correctly
```

## Monitoring

### Logs

```bash
# Backend logs
cd backend && npm run dev

# Docker service logs
docker-compose logs -f

# Specific service
docker-compose logs -f postgres
```

### Database

```bash
# Connect to PostgreSQL
docker exec -it x402-postgres psql -U x402_user -d x402_db

# List tables
\dt

# Query orders
SELECT * FROM orders ORDER BY created_at DESC LIMIT 10;
```

### Redis

```bash
# Connect to Redis CLI
docker exec -it x402-redis redis-cli

# Monitor commands
MONITOR

# Get all keys
KEYS *
```

## Deployment

### Docker Build

```bash
# Build all images
docker-compose build

# Build specific service
docker-compose build backend

# Push to registry
docker tag x402-backend:latest your-registry/x402-backend:latest
docker push your-registry/x402-backend:latest
```

### Kubernetes Deployment

```bash
# Apply all manifests
kubectl apply -f infra/k8s/

# Check status
kubectl get pods -n x402

# View logs
kubectl logs -f deployment/x402-backend -n x402
```

## Support

- Documentation: https://docs.x402.com
- GitHub Issues: https://github.com/x402/x402-shopify/issues
- Discord: https://discord.gg/x402
- Email: support@x402.com
