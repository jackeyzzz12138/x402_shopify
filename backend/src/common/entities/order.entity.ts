import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { Store } from './store.entity';
import { Agent } from './agent.entity';
import { Payment } from './payment.entity';

export enum OrderStatus {
  INITIATED = 'INITIATED',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  PAYMENT_CONFIRMED = 'PAYMENT_CONFIRMED',
  SHOPIFY_ORDER_CREATED = 'SHOPIFY_ORDER_CREATED',
  FULFILLMENT_PENDING = 'FULFILLMENT_PENDING',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  COMPLETED = 'COMPLETED',
  PAYMENT_EXPIRED = 'PAYMENT_EXPIRED',
  CANCELLED = 'CANCELLED',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
}

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  requestId: string; // x402 request ID

  @Column({ nullable: true })
  shopifyOrderId: string;

  @Column()
  storeId: string;

  @ManyToOne(() => Store, (store) => store.orders)
  @JoinColumn({ name: 'storeId' })
  store: Store;

  @Column()
  agentId: string;

  @ManyToOne(() => Agent)
  @JoinColumn({ name: 'agentId' })
  agent: Agent;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.INITIATED,
  })
  status: OrderStatus;

  @Column({ type: 'jsonb' })
  items: Array<{
    productId: string;
    variantId?: string;
    quantity: number;
    price: string;
    title: string;
  }>;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  shipping: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  tax: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column()
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  shippingAddress: {
    address1: string;
    address2?: string;
    city: string;
    province?: string;
    country: string;
    zip: string;
    phone?: string;
  };

  @OneToOne(() => Payment, (payment) => payment.order)
  payment: Payment;

  @Column({ type: 'jsonb', nullable: true })
  fulfillment: {
    trackingNumber?: string;
    trackingUrl?: string;
    carrier?: string;
    shippedAt?: Date;
    deliveredAt?: Date;
  };

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
