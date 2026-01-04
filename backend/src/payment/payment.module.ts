import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { BlockchainService } from './services/blockchain.service';
import { PaymentVerificationService } from './services/payment-verification.service';
import { RefundService } from './services/refund.service';
import { WalletService } from './services/wallet.service';
import { PaymentController } from './controllers/payment.controller';

@Module({
  imports: [CommonModule],
  controllers: [PaymentController],
  providers: [
    BlockchainService,
    PaymentVerificationService,
    RefundService,
    WalletService,
  ],
  exports: [
    BlockchainService,
    PaymentVerificationService,
    RefundService,
    WalletService,
  ],
})
export class PaymentModule {}
