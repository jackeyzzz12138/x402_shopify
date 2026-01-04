import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from '../../common/entities/order.entity';
import { ShopifyAuthService } from './shopify-auth.service';
import { LoggerService } from '../../common/services/logger.service';

@Injectable()
export class ShopifyOrderService {
  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    private shopifyAuthService: ShopifyAuthService,
    private logger: LoggerService,
  ) {}

  /**
   * Create Shopify order from x402 payment confirmation
   */
  async createShopifyOrder(orderId: string): Promise<void> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['store', 'agent'],
    });

    if (!order) {
      throw new Error('Order not found');
    }

    if (order.shopifyOrderId) {
      this.logger.warn(`Order already has Shopify ID: ${order.shopifyOrderId}`, 'ShopifyOrder');
      return;
    }

    try {
      // Build Shopify order payload
      const shopifyOrderData = {
        order: {
          line_items: order.items.map((item) => ({
            variant_id: item.variantId,
            quantity: item.quantity,
            price: item.price,
          })),
          customer: {
            email: order.agent.metadata?.email || `agent-${order.agent.identifier}@x402.ai`,
          },
          shipping_address: order.shippingAddress,
          financial_status: 'paid',
          tags: 'x402,ai-customer,blockchain-verified',
          note: `x402 Payment - Agent: ${order.agent.identifier}\nTransaction Hash: ${order.payment?.transactionHash}`,
          transactions: [
            {
              kind: 'sale',
              status: 'success',
              amount: order.total,
              gateway: 'x402 Cryptocurrency',
            },
          ],
        },
      };

      // Create order via Shopify API
      const response = await this.shopifyAuthService.makeShopifyRequest(
        order.storeId,
        '/orders.json',
        'POST',
        shopifyOrderData,
      );

      // Update order with Shopify ID
      order.shopifyOrderId = response.order.id.toString();
      order.status = 'SHOPIFY_ORDER_CREATED' as any;
      await this.orderRepository.save(order);

      this.logger.log(
        `Shopify order created: ${order.shopifyOrderId} for x402 order: ${orderId}`,
        'ShopifyOrder',
      );
    } catch (error) {
      this.logger.error(
        `Failed to create Shopify order: ${error.message}`,
        error.stack,
        'ShopifyOrder',
      );
      throw error;
    }
  }

  /**
   * Handle fulfillment webhook
   */
  async handleFulfillmentCreate(storeId: string, webhookData: any): Promise<void> {
    const order = await this.orderRepository.findOne({
      where: {
        storeId,
        shopifyOrderId: webhookData.order_id.toString(),
      },
    });

    if (!order) {
      this.logger.warn(`Order not found for fulfillment webhook`, 'ShopifyOrder');
      return;
    }

    order.fulfillment = {
      trackingNumber: webhookData.tracking_number,
      trackingUrl: webhookData.tracking_url,
      carrier: webhookData.tracking_company,
      shippedAt: new Date(webhookData.created_at),
    };
    order.status = 'SHIPPED' as any;

    await this.orderRepository.save(order);

    this.logger.log(`Order fulfilled: ${order.id}`, 'ShopifyOrder');
  }
}
