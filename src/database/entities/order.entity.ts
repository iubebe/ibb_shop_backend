import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../enums.js';
import { numericTransformer } from '../transformers.js';
import { BaseEntity } from './base.entity.js';
import { Branch } from './branch.entity.js';
import { Customer } from './customer.entity.js';
import { DiningTable } from './dining-table.entity.js';
import { OrderItem } from './order-item.entity.js';
import { User } from './user.entity.js';
import { Voucher } from './voucher.entity.js';

@Entity('orders')
@Index(['branchId', 'status'])
// Order history / dashboard: one branch, newest first, by day range.
@Index('IDX_orders_branch_createdAt', ['branchId', 'createdAt'])
// Revenue (dashboard, finance): paid orders of a branch in a paidAt range.
@Index('IDX_orders_branch_status_paidAt', ['branchId', 'status', 'paidAt'])
export class Order extends BaseEntity {
  @Column({ type: 'uuid' })
  branchId: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'branchId' })
  branch: Relation<Branch>;

  /** Null for a manually-created order that is not tied to a table. */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  tableId: string | null;

  @ManyToOne(() => DiningTable, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'tableId' })
  table: Relation<DiningTable> | null;

  /** Null when the guest submitted the order. */
  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'createdByUserId' })
  createdByUser: Relation<User> | null;

  /** Null when no customer info was given (e.g. guest orders). */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  customerId: string | null;

  @ManyToOne(() => Customer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'customerId' })
  customer: Relation<Customer> | null;

  /** Customer details as entered on this order; editing the customer later leaves them untouched. */
  @Column({ type: 'varchar', nullable: true })
  customerName: string | null;

  @Column({ type: 'varchar', nullable: true })
  customerPhone: string | null;

  @Column({ type: 'varchar', nullable: true })
  customerAddress: string | null;

  /** Requested delivery time; only set on orders for the "Online" table. */
  @Column({ type: 'timestamptz', nullable: true })
  deliveryAt: Date | null;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.PENDING_CONFIRMATION,
  })
  status: OrderStatus;

  /** Set at checkout on the POS. */
  @Column({ type: 'enum', enum: PaymentMethod, nullable: true })
  paymentMethod: PaymentMethod | null;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  paymentStatus: PaymentStatus;

  /** Amount payable, after any voucher discount. Revenue reports sum this. */
  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  total: number;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  voucherId: string | null;

  @ManyToOne(() => Voucher, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'voucherId' })
  voucher: Relation<Voucher> | null;

  /** Code as applied; renaming the voucher later leaves printed history untouched. */
  @Column({ type: 'varchar', nullable: true })
  voucherCode: string | null;

  /** VND taken off the item subtotal (`total + discountAmount`). */
  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  discountAmount: number;

  @Column({ type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @OneToMany(() => OrderItem, (item) => item.order)
  items: Relation<OrderItem[]>;
}
