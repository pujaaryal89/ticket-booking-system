import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { Tier } from '../../tiers/entities/tier.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { BookingStatus } from '../enums/booking-status.enum.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';

@Entity('bookings')
@Check('CHK_bookings_quantity_positive', '"quantity" > 0')
@Check('CHK_bookings_amount_positive', '"amount_cents" > 0')
@Index('IDX_bookings_status_created_at', ['status', 'createdAt'])
export class Booking {
  @PrimaryGeneratedColumn({ type: 'int' })
  id: number;

  @ManyToOne(() => User, (user) => user.bookings, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @Index()
  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @ManyToOne(() => Tier, (tier) => tier.bookings, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'tier_id' })
  tier: Relation<Tier>;

  @Index()
  @Column({ name: 'tier_id', type: 'int' })
  tierId: number;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  /** Total charged: quantity × tier.priceCents, snapshotted at creation. */
  @Column({ name: 'amount_cents', type: 'int' })
  amountCents: number;

  @Column({ type: 'enum', enum: BookingStatus, default: BookingStatus.PENDING })
  status: BookingStatus;

  @Column({ name: 'payment_method', type: 'enum', enum: PaymentMethod })
  paymentMethod: PaymentMethod;

  @Column({
    name: 'payment_reference',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  paymentReference: string | null;

  /** Gateway-side id (eSewa transaction_uuid / Khalti pidx), set once payment starts. */
  @Column({
    name: 'gateway_txn_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  @Index('UQ_bookings_gateway_txn_id', { unique: true })
  gatewayTxnId: string | null;

  /** Khalti's payment page, kept so the user can resume an unfinished payment. */
  @Column({
    name: 'gateway_payment_url',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  gatewayPaymentUrl: string | null;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 100 })
  @Index('UQ_bookings_idempotency_key', { unique: true })
  idempotencyKey: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
