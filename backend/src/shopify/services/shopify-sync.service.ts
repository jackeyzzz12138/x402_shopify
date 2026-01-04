import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../../common/entities/product.entity';
import { Store } from '../../common/entities/store.entity';
import { ShopifyAuthService } from './shopify-auth.service';
import { LoggerService } from '../../common/services/logger.service';

@Injectable()
export class ShopifySyncService {
  constructor(
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(Store)
    private storeRepository: Repository<Store>,
    private shopifyAuthService: ShopifyAuthService,
    private logger: LoggerService,
  ) {}

  /**
   * Full product catalog sync
   */
  async syncAllProducts(storeId: string): Promise<void> {
    this.logger.log(`Starting full product sync for store: ${storeId}`, 'ShopifySync');

    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) {
      throw new Error('Store not found');
    }

    try {
      let hasMore = true;
      let pageInfo = null;
      let syncedCount = 0;

      while (hasMore) {
        const endpoint = pageInfo
          ? `/products.json?limit=250&page_info=${pageInfo}`
          : '/products.json?limit=250';

        const response = await this.shopifyAuthService.makeShopifyRequest(
          storeId,
          endpoint,
        );

        const products = response.products;

        for (const shopifyProduct of products) {
          await this.syncProduct(storeId, shopifyProduct);
          syncedCount++;
        }

        // Check for pagination
        hasMore = products.length === 250;
        pageInfo = response.pageInfo?.nextPageInfo;
      }

      store.lastSyncedAt = new Date();
      await this.storeRepository.save(store);

      this.logger.log(
        `Product sync completed. Synced ${syncedCount} products for store: ${storeId}`,
        'ShopifySync',
      );
    } catch (error) {
      this.logger.error(
        `Product sync failed: ${error.message}`,
        error.stack,
        'ShopifySync',
      );
      throw error;
    }
  }

  /**
   * Sync single product
   */
  async syncProduct(storeId: string, shopifyProduct: any): Promise<Product> {
    let product = await this.productRepository.findOne({
      where: {
        storeId,
        shopifyProductId: shopifyProduct.id.toString(),
      },
    });

    const variants = shopifyProduct.variants.map((v: any) => ({
      id: v.id.toString(),
      title: v.title,
      price: v.price,
      sku: v.sku,
      inventoryQuantity: v.inventory_quantity,
    }));

    const images = shopifyProduct.images.map((img: any) => ({
      id: img.id.toString(),
      src: img.src,
      alt: img.alt,
    }));

    const totalInventory = variants.reduce(
      (sum: number, v: any) => sum + (v.inventoryQuantity || 0),
      0,
    );

    if (product) {
      // Update existing product
      product.title = shopifyProduct.title;
      product.description = shopifyProduct.body_html;
      product.variants = variants;
      product.images = images;
      product.price = parseFloat(shopifyProduct.variants[0].price);
      product.inventoryQuantity = totalInventory;
      product.lastSyncedAt = new Date();
    } else {
      // Create new product
      product = this.productRepository.create({
        shopifyProductId: shopifyProduct.id.toString(),
        storeId,
        title: shopifyProduct.title,
        description: shopifyProduct.body_html,
        aiDescription: this.generateAIDescription(shopifyProduct),
        variants,
        images,
        price: parseFloat(shopifyProduct.variants[0].price),
        currency: 'USD',
        inventoryQuantity: totalInventory,
        aiEnabled: false,
        lastSyncedAt: new Date(),
      });
    }

    await this.productRepository.save(product);
    return product;
  }

  /**
   * Handle product create webhook
   */
  async handleProductCreate(storeId: string, webhookData: any): Promise<void> {
    this.logger.log(`Product created webhook for store: ${storeId}`, 'ShopifySync');
    await this.syncProduct(storeId, webhookData);
  }

  /**
   * Handle product update webhook
   */
  async handleProductUpdate(storeId: string, webhookData: any): Promise<void> {
    this.logger.log(`Product updated webhook for store: ${storeId}`, 'ShopifySync');
    await this.syncProduct(storeId, webhookData);
  }

  /**
   * Handle product delete webhook
   */
  async handleProductDelete(storeId: string, webhookData: any): Promise<void> {
    this.logger.log(`Product deleted webhook for store: ${storeId}`, 'ShopifySync');
    
    await this.productRepository.delete({
      storeId,
      shopifyProductId: webhookData.id.toString(),
    });
  }

  /**
   * Handle inventory update webhook
   */
  async handleInventoryUpdate(storeId: string, webhookData: any): Promise<void> {
    this.logger.log(`Inventory updated webhook for store: ${storeId}`, 'ShopifySync');

    const product = await this.productRepository.findOne({
      where: { storeId },
    });

    if (product) {
      // Update inventory quantity
      const variants = product.variants.map((v) => {
        if (v.id === webhookData.inventory_item_id.toString()) {
          return { ...v, inventoryQuantity: webhookData.available };
        }
        return v;
      });

      product.variants = variants;
      product.inventoryQuantity = variants.reduce(
        (sum, v) => sum + (v.inventoryQuantity || 0),
        0,
      );
      product.lastSyncedAt = new Date();

      await this.productRepository.save(product);
    }
  }

  /**
   * Generate AI-optimized product description
   */
  private generateAIDescription(shopifyProduct: any): string {
    // Simple AI description generation
    // In production, you might use GPT-4 or similar
    const title = shopifyProduct.title;
    const description = shopifyProduct.body_html?.replace(/<[^>]*>/g, '') || '';
    
    return `${title}. ${description.substring(0, 200)}...`;
  }
}
