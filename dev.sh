#!/bin/bash

# Quick start script for development

echo "🚀 Starting x402 Shopify Commerce Platform in Development Mode"
echo "=============================================================="

# Start Docker services
echo "Starting Docker services..."
docker-compose up -d

# Wait for services
echo "Waiting for services to start..."
sleep 5

# Start backend in background
echo "Starting backend server..."
cd backend
npm run dev &
BACKEND_PID=$!
cd ..

# Start frontend in background
echo "Starting frontend server..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo "✓ Services started!"
echo "=============================================================="
echo "Backend API:        http://localhost:3000"
echo "API Documentation:  http://localhost:3000/api/docs"
echo "Frontend Dashboard: http://localhost:3001"
echo "PostgreSQL:         localhost:5432"
echo "Redis:              localhost:6379"
echo "RabbitMQ Admin:     http://localhost:15672 (guest/guest)"
echo "=============================================================="
echo ""
echo "Press Ctrl+C to stop all services"

# Wait for Ctrl+C
trap "echo 'Stopping services...'; kill $BACKEND_PID $FRONTEND_PID; docker-compose stop; exit" INT
wait
