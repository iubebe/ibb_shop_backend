import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import type { Relation } from 'typeorm';
import { VoucherDiscountType } from '../enums.js';
import { numericTransformer } from '../transformers.js';
import { BaseEntity } from './base.entity.js';
import { Branch } from './branch.entity.js';

const money = {
  type: 'numeric',
  precision: 12,
  scale: 2,
  transformer: numericTransformer,
} as const;

/** A discount code staff apply to an order at checkout. */
@Entity('vouchers')
@Index('UQ_vouchers_branch_code', ['branchId', 'code'], { unique: true })
export class Voucher extends BaseEntity {
  @Column({ type: 'uuid' })
  branchId: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'branchId' })
  branch: Relation<Branch>;

  /** Upper-case, unique per branch. */
  @Column({ type: 'varchar', length: 32 })
  code: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar' })
  discountType: VoucherDiscountType;

  @Column(money)
  discountValue: number;

  /** Cap for percent vouchers; null = no cap. */
  @Column({ ...money, nullable: true })
  maxDiscount: number | null;

  @Column({ ...money, default: 0 })
  minOrderAmount: number;

  @Column({ type: 'timestamptz', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endsAt: Date | null;

  /** Paid orders allowed to use it; null = unlimited. */
  @Column({ type: 'int', nullable: true })
  usageLimit: number | null;

  /** Incremented when an order using it is paid. */
  @Column({ type: 'int', default: 0 })
  usedCount: number;

  @Column({ default: true })
  isActive: boolean;
}
