import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';
import { EncryptionService } from '../../common/services/encryption.service';
import { LoggerService } from '../../common/services/logger.service';

@Injectable()
export class WalletService {
  private readonly masterWallet: ethers.HDNodeWallet;
  private readonly hotWalletPrivateKey: string;

  constructor(
    private configService: ConfigService,
    private encryptionService: EncryptionService,
    private logger: LoggerService,
  ) {
    // Initialize master wallet for HD derivation
    const mnemonic = this.configService.get<string>('MASTER_WALLET_MNEMONIC');
    this.masterWallet = ethers.Wallet.fromPhrase(mnemonic || ethers.Wallet.createRandom().mnemonic.phrase);

    // Hot wallet for refunds
    this.hotWalletPrivateKey = this.configService.get<string>('HOT_WALLET_PRIVATE_KEY');
  }

  /**
   * Generate unique payment address for an order using HD wallet derivation
   */
  async generatePaymentAddress(orderId: string): Promise<string> {
    // Use order ID hash as derivation index
    const orderIdHash = this.encryptionService.hash(orderId);
    const index = parseInt(orderIdHash.substring(0, 8), 16) % 1000000;

    // Derive child wallet at index
    const derivationPath = `m/44'/60'/0'/0/${index}`;
    const childWallet = this.masterWallet.derivePath(derivationPath);

    this.logger.log(
      `Generated payment address for order ${orderId}: ${childWallet.address}`,
      'Wallet',
    );

    return childWallet.address;
  }

  /**
   * Get private key for a payment address
   */
  async getPrivateKeyForPaymentAddress(
    orderId: string,
  ): Promise<string> {
    const orderIdHash = this.encryptionService.hash(orderId);
    const index = parseInt(orderIdHash.substring(0, 8), 16) % 1000000;

    const derivationPath = `m/44'/60'/0'/0/${index}`;
    const childWallet = this.masterWallet.derivePath(derivationPath);

    return childWallet.privateKey;
  }

  /**
   * Get hot wallet for refunds
   */
  getHotWalletPrivateKey(): string {
    return this.hotWalletPrivateKey;
  }

  /**
   * Sign message with hot wallet
   */
  async signMessage(message: string): Promise<string> {
    const wallet = new ethers.Wallet(this.hotWalletPrivateKey);
    return await wallet.signMessage(message);
  }

  /**
   * Verify wallet signature
   */
  async verifySignature(
    message: string,
    signature: string,
    expectedAddress: string,
  ): Promise<boolean> {
    try {
      const recoveredAddress = ethers.verifyMessage(message, signature);
      return recoveredAddress.toLowerCase() === expectedAddress.toLowerCase();
    } catch (error) {
      this.logger.error(
        `Signature verification failed: ${error.message}`,
        error.stack,
        'Wallet',
      );
      return false;
    }
  }

  /**
   * Get wallet balance
   */
  async getBalance(
    address: string,
    network: string,
    provider: ethers.Provider,
  ): Promise<string> {
    const balance = await provider.getBalance(address);
    return ethers.formatEther(balance);
  }
}
