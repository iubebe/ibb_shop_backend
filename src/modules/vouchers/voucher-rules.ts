import type { Voucher } from '../../database/entities/voucher.entity.js';
import { VoucherDiscountType } from '../../database/enums.js';

type Rule = Pick<Voucher, 'discountType' | 'discountValue' | 'maxDiscount'>;

/** VND off `subtotal`: whole dong (rounded down), never more than the subtotal. */
export function computeDiscount(voucher: Rule, subtotal: number): number {
  const raw =
    voucher.discountType === VoucherDiscountType.PERCENT
      ? Math.min(
          (subtotal * voucher.discountValue) / 100,
          voucher.maxDiscount ?? Infinity,
        )
      : voucher.discountValue;
  return Math.min(Math.floor(raw), subtotal);
}

/** Why the voucher cannot be used on this subtotal right now, or null when it can. */
export function voucherProblem(
  voucher: Voucher,
  subtotal: number,
  now = new Date(),
): string | null {
  if (!voucher.isActive) return 'Voucher đang tắt';
  if (voucher.startsAt && now < voucher.startsAt) return 'Voucher chưa đến ngày áp dụng';
  if (voucher.endsAt && now > voucher.endsAt) return 'Voucher đã hết hạn';
  if (voucher.usageLimit !== null && voucher.usedCount >= voucher.usageLimit) {
    return 'Voucher đã hết lượt dùng';
  }
  if (subtotal < voucher.minOrderAmount) {
    return `Đơn chưa đạt mức tối thiểu ${voucher.minOrderAmount.toLocaleString('vi-VN')}đ của voucher`;
  }
  return null;
}
