"""
ShopifyStore class for x402 Shopify Commerce SDK

This class provides an interface for AI agents to interact with Shopify stores
through the Model Context Protocol (MCP).
"""

import asyncio
from typing import List, Dict, Any, Optional
import aiohttp
import websockets
import json
from .models import Product, Order, PaymentRequest, OrderItem, SearchFilters
from .exceptions import MCPError


class ShopifyStore:
    """
    Interface to a Shopify store through MCP
    
    Args:
        mcp_endpoint: WebSocket endpoint for MCP server (e.g., "wss://store123.x402.com/mcp")
        store_id: Unique identifier for the store
        api_key: Optional API key for authentication
    
    Example:
        ```python
        store = ShopifyStore(
            mcp_endpoint="wss://store123.x402.com/mcp",
            store_id="shop_abc123"
        )
        
        # Search for products
        products = await store.search("blue pens for office")
        
        # Make a purchase
        payment_request = await store.initiate_purchase(
            items=[{"product_id": products[0].id, "quantity": 20}],
            shipping_address={...}
        )
        ```
    """
    
    def __init__(
        self,
        mcp_endpoint: str,
        store_id: str,
        api_key: Optional[str] = None,
    ):
        self.mcp_endpoint = mcp_endpoint
        self.store_id = store_id
        self.api_key = api_key
        self.ws: Optional[websockets.WebSocketClientProtocol] = None
        self._request_id = 0
    
    async def connect(self):
        """Establish WebSocket connection to MCP server"""
        try:
            self.ws = await websockets.connect(self.mcp_endpoint)
        except Exception as e:
            raise MCPError(f"Failed to connect to MCP server: {str(e)}")
    
    async def disconnect(self):
        """Close WebSocket connection"""
        if self.ws:
            await self.ws.close()
    
    async def _send_request(self, method: str, params: Dict[str, Any]) -> Any:
        """Send JSON-RPC request to MCP server"""
        if not self.ws:
            await self.connect()
        
        self._request_id += 1
        request = {
            "jsonrpc": "2.0",
            "id": self._request_id,
            "method": method,
            "params": params,
        }
        
        await self.ws.send(json.dumps(request))
        response = await self.ws.recv()
        data = json.loads(response)
        
        if "error" in data:
            raise MCPError(f"MCP Error: {data['error']['message']}")
        
        return data.get("result")
    
    async def search(
        self,
        query: str,
        filters: Optional[SearchFilters] = None,
        limit: int = 20,
    ) -> List[Product]:
        """
        Search for products using natural language or filters
        
        Args:
            query: Search query (e.g., "blue pens for office")
            filters: Optional filters (price range, categories, etc.)
            limit: Maximum number of results
            
        Returns:
            List of matching products
        """
        params = {
            "tool": "product_search",
            "arguments": {
                "query": query,
                "filters": filters.dict() if filters else {},
                "limit": limit,
            },
        }
        
        result = await self._send_request("tools/call", params)
        
        # Parse products from result
        products = [Product(**p) for p in result.get("products", [])]
        return products
    
    async def get_product(self, product_id: str) -> Product:
        """
        Get detailed information about a specific product
        
        Args:
            product_id: Product ID
            
        Returns:
            Product details
        """
        params = {
            "tool": "get_product_details",
            "arguments": {"product_id": product_id},
        }
        
        result = await self._send_request("tools/call", params)
        return Product(**result["product"])
    
    async def check_inventory(
        self,
        product_id: str,
        variant_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Check product inventory availability
        
        Args:
            product_id: Product ID
            variant_id: Optional variant ID
            
        Returns:
            Inventory information
        """
        params = {
            "tool": "check_inventory",
            "arguments": {
                "product_id": product_id,
                "variant_id": variant_id,
            },
        }
        
        result = await self._send_request("tools/call", params)
        return result
    
    async def calculate_total(
        self,
        items: List[OrderItem],
        shipping_address: Dict[str, str],
    ) -> Dict[str, Any]:
        """
        Calculate order total including shipping and tax
        
        Args:
            items: List of items to purchase
            shipping_address: Shipping address
            
        Returns:
            Total calculation with breakdown
        """
        params = {
            "tool": "calculate_total",
            "arguments": {
                "items": [item.dict() for item in items],
                "shipping_address": shipping_address,
            },
        }
        
        result = await self._send_request("tools/call", params)
        return result
    
    async def initiate_purchase(
        self,
        items: List[OrderItem],
        shipping_address: Dict[str, str],
        agent_identifier: str,
    ) -> PaymentRequest:
        """
        Initiate purchase and get payment request
        
        Args:
            items: List of items to purchase
            shipping_address: Shipping address
            agent_identifier: AI agent identifier
            
        Returns:
            Payment request with blockchain details
        """
        params = {
            "tool": "initiate_purchase",
            "arguments": {
                "items": [item.dict() for item in items],
                "shipping_address": shipping_address,
                "agent_identifier": agent_identifier,
            },
        }
        
        result = await self._send_request("tools/call", params)
        return PaymentRequest(**result["payment_request"])
    
    async def check_payment_status(self, payment_id: str) -> Dict[str, Any]:
        """
        Check status of a payment
        
        Args:
            payment_id: Payment ID
            
        Returns:
            Payment status information
        """
        params = {
            "tool": "check_payment_status",
            "arguments": {"payment_id": payment_id},
        }
        
        result = await self._send_request("tools/call", params)
        return result
    
    async def wait_for_order(
        self,
        request_id: str,
        timeout: int = 300,
    ) -> Order:
        """
        Wait for order to be created after payment confirmation
        
        Args:
            request_id: Payment request ID
            timeout: Maximum wait time in seconds
            
        Returns:
            Created order
        """
        start_time = asyncio.get_event_loop().time()
        
        while True:
            status = await self.check_payment_status(request_id)
            
            if status.get("order_id"):
                # Order created
                return Order(**status["order"])
            
            if status.get("status") == "failed":
                raise MCPError("Payment failed")
            
            if status.get("status") == "expired":
                raise MCPError("Payment expired")
            
            # Check timeout
            if asyncio.get_event_loop().time() - start_time > timeout:
                raise MCPError("Timeout waiting for order creation")
            
            # Wait before checking again
            await asyncio.sleep(5)
    
    async def get_order(self, order_id: str) -> Order:
        """
        Get order details
        
        Args:
            order_id: Order ID
            
        Returns:
            Order details
        """
        # Use MCP resources API
        params = {
            "uri": f"store://orders/{order_id}",
        }
        
        result = await self._send_request("resources/read", params)
        return Order(**result["order"])
    
    async def list_products(
        self,
        limit: int = 100,
        offset: int = 0,
    ) -> List[Product]:
        """
        List all products in the catalog
        
        Args:
            limit: Maximum number of products
            offset: Offset for pagination
            
        Returns:
            List of products
        """
        params = {
            "uri": f"store://products?limit={limit}&offset={offset}",
        }
        
        result = await self._send_request("resources/read", params)
        products = [Product(**p) for p in result.get("products", [])]
        return products
