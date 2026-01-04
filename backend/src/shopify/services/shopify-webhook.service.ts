import { Injectable } from '@nestjs/common';
import { ShopifySyncService } from './shopify-sync.service';
import { ShopifyOrderService } from './shopify-order.service';
import { ShopifyAuthService } from './shopify-auth.service';
import { LoggerService } from '../../common/services/logger.service';

@Injectable()
export class ShopifyWebhookService {
  constructor(
    private shopifyAuthService: ShopifyAuthService,
    private shopifySyncService: ShopifySyncService,
    private shopifyOrderService: ShopifyOrderService,
    private logger: LoggerService,
  ) {}

  async handleWebhook(topic: string, hmac: string, body: any): Promise<void> {
    // Verify HMAC
    const bodyString = JSON.stringify(body);
    const isValid = this.shopifyAuthService.verifyWebhookHmac(bodyString, hmac);

    if (!isValid) {
      this.logger.error('Invalid webhook HMAC signature', '', 'ShopifyWebhook');
      throw new Error('Invalid webhook signature');
    }

    this.logger.log(`Received webhook: ${topic}`, 'ShopifyWebhook');

    // Route to appropriate handler
    const storeId = body.shop_id || body.store_id;

    switch (topic) {
      case 'products/create':
        await this.shopifySyncService.handleProductCreate(storeId, body);
        break;

      case 'products/update':
        await this.shopifySyncService.handleProductUpdate(storeId, body);
        break;

      case 'products/delete':
        await this.shopifySyncService.handleProductDelete(storeId, body);
        break;

      case 'inventory_levels/update':
        await this.shopifySyncService.handleInventoryUpdate(storeId, body);
        break;

      case 'fulfillments/create':
        await this.shopifyOrderService.handleFulfillmentCreate(storeId, body);
        break;

      default:
        this.logger.warn(`Unhandled webhook topic: ${topic}`, 'ShopifyWebhook');
    }
  }
}
