import type { VoucherDiscountType } from '../../database/enums.js';

export interface VoucherView {
  id: string;
  code: string;
  name: string;
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscount: number | null;
  minOrderAmount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  usedCount: number;
  isActive: boolean;
}
