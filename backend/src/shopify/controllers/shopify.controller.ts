import { Controller, Post, Body, Headers, Get, Query, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ShopifyAuthService } from '../services/shopify-auth.service';
import { ShopifySyncService } from '../services/shopify-sync.service';
import { ShopifyWebhookService } from '../services/shopify-webhook.service';

@ApiTags('shopify')
@Controller('shopify')
export class ShopifyController {
  constructor(
    private shopifyAuthService: ShopifyAuthService,
    private shopifySyncService: ShopifySyncService,
    private shopifyWebhookService: ShopifyWebhookService,
  ) {}

  @Get('auth')
  @ApiOperation({ summary: 'Start Shopify OAuth flow' })
  async startAuth(@Query('shop') shop: string) {
    const redirectUri = `${process.env.FRONTEND_URL}/shopify/callback`;
    const authUrl = this.shopifyAuthService.generateAuthUrl(shop, redirectUri);
    return { authUrl };
  }

  @Get('callback')
  @ApiOperation({ summary: 'Handle Shopify OAuth callback' })
  async handleCallback(
    @Query('shop') shop: string,
    @Query('code') code: string,
  ) {
    const accessToken = await this.shopifyAuthService.exchangeToken(shop, code);
    
    // Get shop info
    const shopInfo = await this.shopifyAuthService.makeShopifyRequest(
      null,
      '/shop.json',
    );

    const store = await this.shopifyAuthService.saveStoreConnection(
      shop,
      accessToken,
      shopInfo,
    );

    // Start initial product sync
    await this.shopifySyncService.syncAllProducts(store.id);

    return { success: true, storeId: store.id };
  }

  @Post('webhooks/:topic')
  @ApiOperation({ summary: 'Handle Shopify webhooks' })
  async handleWebhook(
    @Param('topic') topic: string,
    @Headers('X-Shopify-Hmac-Sha256') hmac: string,
    @Body() body: any,
  ) {
    return await this.shopifyWebhookService.handleWebhook(topic, hmac, body);
  }

  @Post('stores/:storeId/sync')
  @ApiOperation({ summary: 'Trigger manual product sync' })
  async syncProducts(@Param('storeId') storeId: string) {
    await this.shopifySyncService.syncAllProducts(storeId);
    return { success: true, message: 'Product sync initiated' };
  }
}
