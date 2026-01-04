"""
Agent class for x402 Shopify Commerce SDK

This class represents an AI agent that can autonomously make purchases
using cryptocurrency payments.
"""

import os
from typing import Optional
from eth_account import Account
from web3 import Web3
from .models import PaymentRequest
from .blockchain import BlockchainClient
from .exceptions import PaymentError


class Agent:
    """
    AI Agent for autonomous shopping
    
    Args:
        identifier: Unique identifier for the agent (e.g., "office-assistant-v1")
        wallet_address: Ethereum wallet address for payments
        private_key: Private key for signing transactions (keep secure!)
        api_key: Optional API key for authentication with x402 platform
    
    Example:
        ```python
        agent = Agent(
            identifier="my-shopping-agent",
            wallet_address="0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb",
            private_key=os.getenv("AGENT_PRIVATE_KEY")
        )
        ```
    """
    
    def __init__(
        self,
        identifier: str,
        wallet_address: str,
        private_key: str,
        api_key: Optional[str] = None,
    ):
        self.identifier = identifier
        self.wallet_address = wallet_address
        self.private_key = private_key
        self.api_key = api_key
        
        # Initialize blockchain client
        self.blockchain_client = BlockchainClient()
        
        # Validate wallet
        self._validate_wallet()
    
    def _validate_wallet(self):
        """Validate that private key matches wallet address"""
        account = Account.from_key(self.private_key)
        if account.address.lower() != self.wallet_address.lower():
            raise ValueError("Private key does not match wallet address")
    
    async def pay(self, payment_request: PaymentRequest) -> str:
        """
        Execute cryptocurrency payment for a purchase
        
        Args:
            payment_request: Payment request from store
            
        Returns:
            Transaction hash
            
        Raises:
            PaymentError: If payment fails
        """
        try:
            # Get payment details
            network = payment_request.payment.network
            token_address = payment_request.payment.token_address
            payment_address = payment_request.payment.payment_address
            amount = payment_request.payment.amount
            
            # Execute payment transaction
            tx_hash = await self.blockchain_client.send_usdc(
                network=network,
                to_address=payment_address,
                amount=amount,
                private_key=self.private_key,
            )
            
            return tx_hash
            
        except Exception as e:
            raise PaymentError(f"Payment failed: {str(e)}")
    
    async def sign_message(self, message: str) -> str:
        """
        Sign a message with the agent's private key
        
        Args:
            message: Message to sign
            
        Returns:
            Signature
        """
        account = Account.from_key(self.private_key)
        signed_message = account.sign_message(message.encode())
        return signed_message.signature.hex()
    
    def get_address(self) -> str:
        """Get agent's wallet address"""
        return self.wallet_address
    
    def get_identifier(self) -> str:
        """Get agent's unique identifier"""
        return self.identifier
