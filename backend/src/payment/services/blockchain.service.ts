import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';
import { LoggerService } from '../../common/services/logger.service';

export interface ChainConfig {
  name: string;
  chainId: number;
  rpcUrl: string;
  usdcAddress: string;
  explorerUrl: string;
}

@Injectable()
export class BlockchainService implements OnModuleInit {
  private providers: Map<string, ethers.Provider> = new Map();
  private readonly chains: ChainConfig[];

  constructor(
    private configService: ConfigService,
    private logger: LoggerService,
  ) {
    this.chains = [
      {
        name: 'ethereum',
        chainId: 1,
        rpcUrl: this.configService.get('ETHEREUM_RPC_URL'),
        usdcAddress: this.configService.get('USDC_ETHEREUM'),
        explorerUrl: 'https://etherscan.io',
      },
      {
        name: 'polygon',
        chainId: 137,
        rpcUrl: this.configService.get('POLYGON_RPC_URL'),
        usdcAddress: this.configService.get('USDC_POLYGON'),
        explorerUrl: 'https://polygonscan.com',
      },
      {
        name: 'base',
        chainId: 8453,
        rpcUrl: this.configService.get('BASE_RPC_URL'),
        usdcAddress: this.configService.get('USDC_BASE'),
        explorerUrl: 'https://basescan.org',
      },
      {
        name: 'arbitrum',
        chainId: 42161,
        rpcUrl: this.configService.get('ARBITRUM_RPC_URL'),
        usdcAddress: this.configService.get('USDC_ARBITRUM'),
        explorerUrl: 'https://arbiscan.io',
      },
      {
        name: 'optimism',
        chainId: 10,
        rpcUrl: this.configService.get('OPTIMISM_RPC_URL'),
        usdcAddress: this.configService.get('USDC_OPTIMISM'),
        explorerUrl: 'https://optimistic.etherscan.io',
      },
    ];
  }

  async onModuleInit() {
    // Initialize providers for all chains
    for (const chain of this.chains) {
      try {
        const provider = new ethers.JsonRpcProvider(chain.rpcUrl);
        await provider.getBlockNumber(); // Test connection
        this.providers.set(chain.name, provider);
        this.logger.log(`Connected to ${chain.name} blockchain`, 'Blockchain');
      } catch (error) {
        this.logger.error(
          `Failed to connect to ${chain.name}: ${error.message}`,
          error.stack,
          'Blockchain',
        );
      }
    }
  }

  getProvider(network: string): ethers.Provider {
    const provider = this.providers.get(network);
    if (!provider) {
      throw new Error(`Provider not found for network: ${network}`);
    }
    return provider;
  }

  getChainConfig(network: string): ChainConfig {
    const config = this.chains.find((c) => c.name === network);
    if (!config) {
      throw new Error(`Chain config not found for: ${network}`);
    }
    return config;
  }

  /**
   * Monitor transaction for confirmations
   */
  async monitorTransaction(
    network: string,
    txHash: string,
    requiredConfirmations: number = 3,
  ): Promise<ethers.TransactionReceipt> {
    const provider = this.getProvider(network);
    
    this.logger.log(
      `Monitoring transaction ${txHash} on ${network}`,
      'Blockchain',
    );

    // Wait for transaction to be mined
    const receipt = await provider.waitForTransaction(txHash, requiredConfirmations);
    
    if (!receipt) {
      throw new Error(`Transaction ${txHash} not found`);
    }

    if (receipt.status === 0) {
      throw new Error(`Transaction ${txHash} failed`);
    }

    this.logger.log(
      `Transaction ${txHash} confirmed with ${requiredConfirmations} confirmations`,
      'Blockchain',
    );

    return receipt;
  }

  /**
   * Get USDC token contract instance
   */
  getUSDCContract(network: string): ethers.Contract {
    const provider = this.getProvider(network);
    const config = this.getChainConfig(network);

    // ERC-20 ABI (minimal)
    const abi = [
      'function balanceOf(address owner) view returns (uint256)',
      'function transfer(address to, uint256 amount) returns (bool)',
      'event Transfer(address indexed from, address indexed to, uint256 value)',
    ];

    return new ethers.Contract(config.usdcAddress, abi, provider);
  }

  /**
   * Listen for USDC transfer events to a specific address
   */
  async listenForPayment(
    network: string,
    paymentAddress: string,
    callback: (tx: any) => void,
  ): Promise<void> {
    const contract = this.getUSDCContract(network);
    
    // Listen for Transfer events to our payment address
    const filter = contract.filters.Transfer(null, paymentAddress);
    
    contract.on(filter, async (from, to, value, event) => {
      this.logger.log(
        `Payment received: ${value.toString()} USDC from ${from}`,
        'Blockchain',
      );

      callback({
        from,
        to,
        value: ethers.formatUnits(value, 6), // USDC has 6 decimals
        transactionHash: event.log.transactionHash,
        blockNumber: event.log.blockNumber,
      });
    });
  }

  /**
   * Verify payment transaction
   */
  async verifyPayment(
    network: string,
    txHash: string,
    expectedRecipient: string,
    expectedAmount: string,
    tolerance: number = 0.001, // 0.1% tolerance
  ): Promise<boolean> {
    const provider = this.getProvider(network);
    const contract = this.getUSDCContract(network);

    // Get transaction receipt
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt) {
      throw new Error('Transaction not found');
    }

    // Parse Transfer events
    const transferEvents = receipt.logs
      .filter((log) => log.address.toLowerCase() === contract.target.toLowerCase())
      .map((log) => contract.interface.parseLog(log))
      .filter((parsed) => parsed?.name === 'Transfer');

    if (transferEvents.length === 0) {
      throw new Error('No Transfer events found');
    }

    // Find transfer to our payment address
    const paymentEvent = transferEvents.find(
      (event) => event.args.to.toLowerCase() === expectedRecipient.toLowerCase(),
    );

    if (!paymentEvent) {
      return false;
    }

    // Verify amount (with tolerance for gas variations)
    const receivedAmount = parseFloat(ethers.formatUnits(paymentEvent.args.value, 6));
    const expected = parseFloat(expectedAmount);
    const diff = Math.abs(receivedAmount - expected);
    const withinTolerance = diff / expected <= tolerance;

    return withinTolerance;
  }

  /**
   * Send USDC refund
   */
  async sendRefund(
    network: string,
    toAddress: string,
    amount: string,
    privateKey: string,
  ): Promise<string> {
    const provider = this.getProvider(network);
    const wallet = new ethers.Wallet(privateKey, provider);
    const contract = this.getUSDCContract(network).connect(wallet) as any;

    this.logger.log(
      `Sending refund: ${amount} USDC to ${toAddress} on ${network}`,
      'Blockchain',
    );

    // Convert amount to USDC units (6 decimals)
    const amountInUnits = ethers.parseUnits(amount, 6);

    // Send transaction
    const tx = await contract.transfer(toAddress, amountInUnits);
    await tx.wait();

    this.logger.log(`Refund sent: ${tx.hash}`, 'Blockchain');

    return tx.hash;
  }

  /**
   * Get current gas price
   */
  async getGasPrice(network: string): Promise<bigint> {
    const provider = this.getProvider(network);
    const feeData = await provider.getFeeData();
    return feeData.gasPrice || BigInt(0);
  }

  /**
   * Estimate transaction cost
   */
  async estimateTransactionCost(
    network: string,
    from: string,
    to: string,
    amount: string,
  ): Promise<string> {
    const provider = this.getProvider(network);
    const contract = this.getUSDCContract(network);

    const gasEstimate = await contract.transfer.estimateGas(
      to,
      ethers.parseUnits(amount, 6),
      { from },
    );

    const gasPrice = await this.getGasPrice(network);
    const costInWei = gasEstimate * gasPrice;

    return ethers.formatEther(costInWei);
  }

  /**
   * Get transaction details
   */
  async getTransaction(
    network: string,
    txHash: string,
  ): Promise<ethers.TransactionResponse | null> {
    const provider = this.getProvider(network);
    return await provider.getTransaction(txHash);
  }

  /**
   * Get block number
   */
  async getBlockNumber(network: string): Promise<number> {
    const provider = this.getProvider(network);
    return await provider.getBlockNumber();
  }

  /**
   * Generate explorer URL for transaction
   */
  getExplorerUrl(network: string, txHash: string): string {
    const config = this.getChainConfig(network);
    return `${config.explorerUrl}/tx/${txHash}`;
  }
}
