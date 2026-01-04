import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentStatus } from '../../common/entities/payment.entity';
import { Order, OrderStatus } from '../../common/entities/order.entity';
import { BlockchainService } from './blockchain.service';
import { WalletService } from './wallet.service';
import { LoggerService } from '../../common/services/logger.service';

@Injectable()
export class RefundService {
  constructor(
    @InjectRepository(Payment)
    private paymentRepository: Repository<Payment>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    private blockchainService: BlockchainService,
    private walletService: WalletService,
    private logger: LoggerService,
  ) {}

  /**
   * Process refund for cancelled order
   */
  async processRefund(orderId: string, reason?: string): Promise<void> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['payment', 'agent'],
    });

    if (!order) {
      throw new Error('Order not found');
    }

    if (!order.payment) {
      throw new Error('No payment found for order');
    }

    const payment = order.payment;

    // Check if payment can be refunded
    if (payment.status !== PaymentStatus.CONFIRMED) {
      throw new Error('Payment not in refundable state');
    }

    // Check if order is eligible for refund
    if (
      order.status !== OrderStatus.PAYMENT_CONFIRMED &&
      order.status !== OrderStatus.SHOPIFY_ORDER_CREATED &&
      order.status !== OrderStatus.FULFILLMENT_PENDING
    ) {
      throw new Error('Order not eligible for refund');
    }

    try {
      this.logger.log(`Processing refund for order: ${orderId}`, 'Refund');

      // Calculate refund amount (including gas fees)
      const gasCost = await this.blockchainService.estimateTransactionCost(
        payment.network,
        order.store.merchantWalletAddress,
        order.agent.walletAddress,
        payment.amount.toString(),
      );

      const refundAmount = payment.amount;
      const totalRefund = refundAmount; // In production, you might add gas compensation

      // Send refund from hot wallet
      const hotWalletKey = this.walletService.getHotWalletPrivateKey();
      
      const refundTxHash = await this.blockchainService.sendRefund(
        payment.network,
        order.agent.walletAddress,
        totalRefund.toString(),
        hotWalletKey,
      );

      // Update payment record
      payment.refundTransactionHash = refundTxHash;
      payment.refundedAt = new Date();
      payment.status = PaymentStatus.REFUNDED;
      await this.paymentRepository.save(payment);

      // Update order status
      order.status = OrderStatus.REFUNDED;
      order.notes = `${order.notes || ''}\nRefund reason: ${reason || 'Customer requested'}`;
      await this.orderRepository.save(order);

      this.logger.log(
        `Refund processed: ${refundTxHash} for order: ${orderId}`,
        'Refund',
      );

      // If Shopify order exists, mark it as refunded
      if (order.shopifyOrderId) {
        // Call Shopify API to create refund
        // This would be implemented in ShopifyOrderService
      }
    } catch (error) {
      this.logger.error(
        `Refund processing failed: ${error.message}`,
        error.stack,
        'Refund',
      );

      // Update order to refund pending
      order.status = OrderStatus.REFUND_PENDING;
      await this.orderRepository.save(order);

      throw error;
    }
  }

  /**
   * Retry failed refund
   */
  async retryRefund(orderId: string): Promise<void> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId, status: OrderStatus.REFUND_PENDING },
    });

    if (!order) {
      throw new Error('No pending refund found for order');
    }

    await this.processRefund(orderId, 'Retry after failure');
  }

  /**
   * Get refund status
   */
  async getRefundStatus(orderId: string): Promise<any> {
    const payment = await this.paymentRepository.findOne({
      where: { orderId },
    });

    if (!payment) {
      throw new Error('Payment not found');
    }

    if (!payment.refundTransactionHash) {
      return {
        status: 'not_refunded',
        payment: payment,
      };
    }

    // Get refund transaction details
    const refundTx = await this.blockchainService.getTransaction(
      payment.network,
      payment.refundTransactionHash,
    );

    return {
      status: 'refunded',
      payment: payment,
      refundTransaction: refundTx,
      explorerUrl: this.blockchainService.getExplorerUrl(
        payment.network,
        payment.refundTransactionHash,
      ),
    };
  }
}
