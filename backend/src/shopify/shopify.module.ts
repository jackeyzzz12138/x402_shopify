import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { ShopifyAuthService } from './services/shopify-auth.service';
import { ShopifySyncService } from './services/shopify-sync.service';
import { ShopifyOrderService } from './services/shopify-order.service';
import { ShopifyWebhookService } from './services/shopify-webhook.service';
import { ShopifyController } from './controllers/shopify.controller';

@Module({
  imports: [CommonModule],
  controllers: [ShopifyController],
  providers: [
    ShopifyAuthService,
    ShopifySyncService,
    ShopifyOrderService,
    ShopifyWebhookService,
  ],
  exports: [
    ShopifyAuthService,
    ShopifySyncService,
    ShopifyOrderService,
    ShopifyWebhookService,
  ],
})
export class ShopifyModule {}
