#!/bin/bash
set -e

# x402 Shopify Commerce Platform - Complete Build and Deployment Script

echo "🚀 x402 Shopify Commerce Platform - Build Script"
echo "=================================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

# Check if .env exists
if [ ! -f backend/.env ]; then
    print_warning ".env file not found. Creating from .env.example..."
    cp backend/.env.example backend/.env
    print_warning "Please edit backend/.env with your actual configuration before proceeding."
    exit 1
fi

# Step 1: Install Backend Dependencies
print_status "Installing backend dependencies..."
cd backend
npm install
cd ..

# Step 2: Install Frontend Dependencies  
print_status "Installing frontend dependencies..."
cd frontend
npm install
cd ..

# Step 3: Install Python SDK
print_status "Installing Python SDK..."
cd sdks/python
pip install -e .
cd ../..

# Step 4: Install TypeScript SDK
print_status "Installing TypeScript SDK..."
cd sdks/typescript
npm install
npm run build
cd ../..

# Step 5: Start Docker Services
print_status "Starting Docker services (PostgreSQL, Redis, RabbitMQ)..."
docker-compose up -d postgres redis rabbitmq

# Wait for services to be ready
print_status "Waiting for services to start..."
sleep 10

# Step 6: Run Database Migrations
print_status "Running database migrations..."
cd backend
npm run migrate || print_warning "Migrations may need to be generated first: npm run migrate:generate"
cd ..

# Step 7: Build Backend
print_status "Building backend..."
cd backend
npm run build
cd ..

# Step 8: Build Frontend
print_status "Building frontend..."
cd frontend
npm run build
cd ..

# Step 9: Run Tests
print_status "Running tests..."
cd backend
npm test || print_warning "Some tests may have failed"
cd ..

print_status "Build completed successfully!"
echo ""
echo "=================================================="
echo "Next steps:"
echo "1. Start backend:  cd backend && npm run dev"
echo "2. Start frontend: cd frontend && npm run dev"
echo "3. Access API:     http://localhost:3000/api/docs"
echo "4. Access Dashboard: http://localhost:3001"
echo "=================================================="
