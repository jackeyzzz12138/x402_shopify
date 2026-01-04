import { Controller, Post, Get, Param, Body } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PaymentVerificationService } from '../services/payment-verification.service';
import { RefundService } from '../services/refund.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentController {
  constructor(
    private paymentVerificationService: PaymentVerificationService,
    private refundService: RefundService,
  ) {}

  @Post('verify')
  @ApiOperation({ summary: 'Verify payment transaction' })
  async verifyPayment(@Body() body: { transactionHash: string; orderId: string }) {
    // This is called manually if automatic detection fails
    return { message: 'Payment verification initiated' };
  }

  @Get(':id/status')
  @ApiOperation({ summary: 'Get payment status' })
  async getPaymentStatus(@Param('id') paymentId: string) {
    const payment = await this.paymentVerificationService.getPaymentStatus(paymentId);
    return payment;
  }
}

@ApiTags('refunds')
@Controller('refunds')
export class RefundController {
  constructor(private refundService: RefundService) {}

  @Post('create')
  @ApiOperation({ summary: 'Create refund for order' })
  async createRefund(@Body() body: { orderId: string; reason?: string }) {
    await this.refundService.processRefund(body.orderId, body.reason);
    return { success: true, message: 'Refund processed' };
  }

  @Get('orders/:orderId/status')
  @ApiOperation({ summary: 'Get refund status for order' })
  async getRefundStatus(@Param('orderId') orderId: string) {
    return await this.refundService.getRefundStatus(orderId);
  }

  @Post(':orderId/retry')
  @ApiOperation({ summary: 'Retry failed refund' })
  async retryRefund(@Param('orderId') orderId: string) {
    await this.refundService.retryRefund(orderId);
    return { success: true, message: 'Refund retry initiated' };
  }
}
