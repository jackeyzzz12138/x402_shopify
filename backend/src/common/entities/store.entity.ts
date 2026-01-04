import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Product } from './product.entity';
import { Order } from './order.entity';

@Entity('stores')
export class Store {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  shopifyStoreId: string;

  @Column()
  shopDomain: string;

  @Column()
  storeName: string;

  @Column({ nullable: true })
  email: string;

  @Column({ type: 'text' })
  accessToken: string; // Encrypted

  @Column({ type: 'jsonb', nullable: true })
  scopes: string[];

  @Column()
  merchantWalletAddress: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  settings: {
    aiEnabled: boolean;
    minOrderQuantity?: number;
    bulkPricingRules?: Array<{
      minQuantity: number;
      discountPercent: number;
    }>;
    allowedNetworks?: string[];
  };

  @Column({ type: 'timestamp', nullable: true })
  lastSyncedAt: Date;

  @OneToMany(() => Product, (product) => product.store)
  products: Product[];

  @OneToMany(() => Order, (order) => order.store)
  orders: Order[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
