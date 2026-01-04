import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ethers } from 'ethers';
import { Payment, PaymentStatus } from '../../common/entities/payment.entity';
import { Order, OrderStatus } from '../../common/entities/order.entity';
import { BlockchainService } from './blockchain.service';
import { WalletService } from './wallet.service';
import { LoggerService } from '../../common/services/logger.service';
import { RedisService } from '../../common/services/redis.service';

@Injectable()
export class PaymentVerificationService {
  constructor(
    @InjectRepository(Payment)
    private paymentRepository: Repository<Payment>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    private blockchainService: BlockchainService,
    private walletService: WalletService,
    private logger: LoggerService,
    private redisService: RedisService,
  ) {}

  /**
   * Create payment request for an order
   */
  async createPaymentRequest(orderId: string): Promise<Payment> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['store'],
    });

    if (!order) {
      throw new Error('Order not found');
    }

    // Generate unique payment address
    const paymentAddress = await this.walletService.generatePaymentAddress(orderId);

    // Default to Ethereum mainnet and USDC
    const network = 'ethereum';
    const chainId = 1;
    const currency = 'USDC';

    // Payment expires in 30 minutes
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    const payment = this.paymentRepository.create({
      orderId,
      paymentAddress,
      amount: order.total,
      currency,
      network,
      chainId,
      status: PaymentStatus.PENDING,
      confirmations: 0,
      expiresAt,
    });

    await this.paymentRepository.save(payment);

    // Start monitoring for this payment
    this.startMonitoring(payment.id, network, paymentAddress, order.total.toString());

    // Update order status
    order.status = OrderStatus.PAYMENT_PENDING;
    order.expiresAt = expiresAt;
    await this.orderRepository.save(order);

    this.logger.log(
      `Payment request created: ${payment.id} for order: ${orderId}`,
      'PaymentVerification',
    );

    return payment;
  }

  /**
   * Start monitoring blockchain for payment
   */
  private async startMonitoring(
    paymentId: string,
    network: string,
    paymentAddress: string,
    expectedAmount: string,
  ): Promise<void> {
    this.logger.log(
      `Starting payment monitoring for ${paymentId} on ${network}`,
      'PaymentVerification',
    );

    // Listen for USDC transfer to payment address
    await this.blockchainService.listenForPayment(
      network,
      paymentAddress,
      async (tx) => {
        await this.handleIncomingPayment(paymentId, tx, expectedAmount);
      },
    );
  }

  /**
   * Handle incoming payment transaction
   */
  private async handleIncomingPayment(
    paymentId: string,
    tx: any,
    expectedAmount: string,
  ): Promise<void> {
    this.logger.log(
      `Incoming payment detected for ${paymentId}: ${tx.transactionHash}`,
      'PaymentVerification',
    );

    const payment = await this.paymentRepository.findOne({
      where: { id: paymentId },
      relations: ['order'],
    });

    if (!payment) {
      this.logger.error('Payment not found', '', 'PaymentVerification');
      return;
    }

    // Check if payment already processed
    if (payment.status !== PaymentStatus.PENDING) {
      this.logger.warn('Payment already processed', 'PaymentVerification');
      return;
    }

    // Check if payment expired
    if (new Date() > payment.expiresAt) {
      payment.status = PaymentStatus.EXPIRED;
      await this.paymentRepository.save(payment);
      
      payment.order.status = OrderStatus.PAYMENT_EXPIRED;
      await this.orderRepository.save(payment.order);
      
      this.logger.warn('Payment expired', 'PaymentVerification');
      return;
    }

    try {
      // Verify payment details
      const isValid = await this.blockchainService.verifyPayment(
        payment.network,
        tx.transactionHash,
        payment.paymentAddress,
        expectedAmount,
        0.001, // 0.1% tolerance
      );

      if (!isValid) {
        this.logger.error('Payment verification failed', '', 'PaymentVerification');
        return;
      }

      // Update payment with transaction details
      payment.transactionHash = tx.transactionHash;
      payment.blockNumber = tx.blockNumber;

      // Monitor for confirmations
      const receipt = await this.blockchainService.monitorTransaction(
        payment.network,
        tx.transactionHash,
        3, // Required confirmations
      );

      payment.confirmations = 3;
      payment.confirmedAt = new Date();
      payment.status = PaymentStatus.CONFIRMED;
      await this.paymentRepository.save(payment);

      // Update order status
      payment.order.status = OrderStatus.PAYMENT_CONFIRMED;
      await this.orderRepository.save(payment.order);

      // Publish event for order processing
      await this.redisService.publish(
        'payment:confirmed',
        JSON.stringify({
          paymentId: payment.id,
          orderId: payment.orderId,
          transactionHash: tx.transactionHash,
        }),
      );

      this.logger.log(
        `Payment confirmed: ${payment.id} - tx: ${tx.transactionHash}`,
        'PaymentVerification',
      );

      // Trigger Shopify order creation
      // This will be handled by the order processing service
    } catch (error) {
      this.logger.error(
        `Payment verification error: ${error.message}`,
        error.stack,
        'PaymentVerification',
      );

      payment.status = PaymentStatus.FAILED;
      await this.paymentRepository.save(payment);

      payment.order.status = OrderStatus.PAYMENT_FAILED;
      await this.orderRepository.save(payment.order);
    }
  }

  /**
   * Get payment status
   */
  async getPaymentStatus(paymentId: string): Promise<Payment> {
    const payment = await this.paymentRepository.findOne({
      where: { id: paymentId },
      relations: ['order'],
    });

    if (!payment) {
      throw new Error('Payment not found');
    }

    return payment;
  }

  /**
   * Check if payment is expired and update status
   */
  async checkExpiredPayments(): Promise<void> {
    const expiredPayments = await this.paymentRepository
      .createQueryBuilder('payment')
      .where('payment.status = :status', { status: PaymentStatus.PENDING })
      .andWhere('payment.expiresAt < :now', { now: new Date() })
      .getMany();

    for (const payment of expiredPayments) {
      payment.status = PaymentStatus.EXPIRED;
      await this.paymentRepository.save(payment);

      const order = await this.orderRepository.findOne({
        where: { id: payment.orderId },
      });

      if (order) {
        order.status = OrderStatus.PAYMENT_EXPIRED;
        await this.orderRepository.save(order);
      }

      this.logger.log(`Payment expired: ${payment.id}`, 'PaymentVerification');
    }
  }
}
