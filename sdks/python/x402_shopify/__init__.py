"""
x402 Shopify Commerce Python SDK

AI agents can use this SDK to discover products, make purchases, and track orders
from Shopify stores using cryptocurrency payments via the x402 protocol.
"""

__version__ = "1.0.0"
__author__ = "x402 Team"

from .agent import Agent
from .store import ShopifyStore
from .models import Product, Order, PaymentRequest, OrderItem
from .exceptions import X402Error, PaymentError, MCPError

__all__ = [
    "Agent",
    "ShopifyStore",
    "Product",
    "Order",
    "PaymentRequest",
    "OrderItem",
    "X402Error",
    "PaymentError",
    "MCPError",
]
