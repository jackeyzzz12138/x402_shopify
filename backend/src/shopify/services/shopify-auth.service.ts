import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import axios from 'axios';
import { Store } from '../../common/entities/store.entity';
import { EncryptionService } from '../../common/services/encryption.service';
import { LoggerService } from '../../common/services/logger.service';

@Injectable()
export class ShopifyAuthService {
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly scopes: string;

  constructor(
    @InjectRepository(Store)
    private storeRepository: Repository<Store>,
    private configService: ConfigService,
    private encryptionService: EncryptionService,
    private logger: LoggerService,
  ) {
    this.apiKey = this.configService.get<string>('SHOPIFY_API_KEY');
    this.apiSecret = this.configService.get<string>('SHOPIFY_API_SECRET');
    this.scopes = this.configService.get<string>('SHOPIFY_SCOPES');
  }

  /**
   * Generate OAuth authorization URL
   */
  generateAuthUrl(shopDomain: string, redirectUri: string): string {
    const state = this.encryptionService.hash(Date.now().toString());
    const authUrl = `https://${shopDomain}/admin/oauth/authorize?client_id=${this.apiKey}&scope=${this.scopes}&redirect_uri=${redirectUri}&state=${state}`;
    
    this.logger.log(`Generated auth URL for shop: ${shopDomain}`, 'ShopifyAuth');
    return authUrl;
  }

  /**
   * Exchange authorization code for access token
   */
  async exchangeToken(shopDomain: string, code: string): Promise<string> {
    try {
      const response = await axios.post(
        `https://${shopDomain}/admin/oauth/access_token`,
        {
          client_id: this.apiKey,
          client_secret: this.apiSecret,
          code,
        },
      );

      const accessToken = response.data.access_token;
      this.logger.log(`Token exchanged for shop: ${shopDomain}`, 'ShopifyAuth');
      
      return accessToken;
    } catch (error) {
      this.logger.error(`Failed to exchange token: ${error.message}`, error.stack, 'ShopifyAuth');
      throw new Error('Failed to exchange authorization code');
    }
  }

  /**
   * Verify HMAC signature from Shopify webhook
   */
  verifyWebhookHmac(data: string, hmacHeader: string): boolean {
    const secret = this.configService.get<string>('SHOPIFY_WEBHOOK_SECRET');
    return this.encryptionService.verifyHmac(data, hmacHeader, secret);
  }

  /**
   * Save store connection
   */
  async saveStoreConnection(
    shopDomain: string,
    accessToken: string,
    shopifyData: any,
  ): Promise<Store> {
    const encryptedToken = this.encryptionService.encrypt(accessToken);
    
    let store = await this.storeRepository.findOne({
      where: { shopDomain },
    });

    if (store) {
      store.accessToken = encryptedToken;
      store.isActive = true;
      store.storeName = shopifyData.shop.name;
      store.email = shopifyData.shop.email;
    } else {
      store = this.storeRepository.create({
        shopifyStoreId: shopifyData.shop.id.toString(),
        shopDomain,
        storeName: shopifyData.shop.name,
        email: shopifyData.shop.email,
        accessToken: encryptedToken,
        scopes: this.scopes.split(','),
        merchantWalletAddress: '', // Set later by merchant
        isActive: true,
      });
    }

    await this.storeRepository.save(store);
    this.logger.log(`Store connection saved: ${shopDomain}`, 'ShopifyAuth');
    
    return store;
  }

  /**
   * Get decrypted access token
   */
  async getAccessToken(storeId: string): Promise<string> {
    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) {
      throw new Error('Store not found');
    }

    return this.encryptionService.decrypt(store.accessToken);
  }

  /**
   * Make authenticated request to Shopify API
   */
  async makeShopifyRequest(
    storeId: string,
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
    data?: any,
  ): Promise<any> {
    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) {
      throw new Error('Store not found');
    }

    const accessToken = this.encryptionService.decrypt(store.accessToken);
    const url = `https://${store.shopDomain}/admin/api/2024-01${endpoint}`;

    try {
      const response = await axios({
        method,
        url,
        headers: {
          'X-Shopify-Access-Token': accessToken,
          'Content-Type': 'application/json',
        },
        data,
      });

      return response.data;
    } catch (error) {
      this.logger.error(
        `Shopify API request failed: ${error.message}`,
        error.stack,
        'ShopifyAuth',
      );
      throw error;
    }
  }
}
