import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from './entities/store.entity';
import { Product } from './entities/product.entity';
import { Order } from './entities/order.entity';
import { Payment } from './entities/payment.entity';
import { Agent } from './entities/agent.entity';
import { Webhook } from './entities/webhook.entity';
import { RedisService } from './services/redis.service';
import { EncryptionService } from './services/encryption.service';
import { LoggerService } from './services/logger.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Store,
      Product,
      Order,
      Payment,
      Agent,
      Webhook,
    ]),
  ],
  providers: [RedisService, EncryptionService, LoggerService],
  exports: [
    TypeOrmModule,
    RedisService,
    EncryptionService,
    LoggerService,
  ],
})
export class CommonModule {}
