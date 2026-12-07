import type { Voucher } from '../../../database/entities/voucher.entity.js';
import { VoucherDiscountType } from '../../../database/enums.js';
import { computeDiscount, voucherProblem } from '../voucher-rules.js';

const voucher = (over: Partial<Voucher> = {}) =>
  ({
    discountType: VoucherDiscountType.PERCENT,
    discountValue: 10,
    maxDiscount: null,
    minOrderAmount: 0,
    startsAt: null,
    endsAt: null,
    usageLimit: null,
    usedCount: 0,
    isActive: true,
    ...over,
  }) as Voucher;

describe('computeDiscount', () => {
  it('takes a percent, rounded down to whole dong', () => {
    expect(computeDiscount(voucher(), 55_555)).toBe(5555);
  });

  it('caps a percent discount', () => {
    expect(computeDiscount(voucher({ maxDiscount: 20_000 }), 500_000)).toBe(20_000);
  });

  it('never takes more than the subtotal', () => {
    const fixed = voucher({ discountType: VoucherDiscountType.FIXED, discountValue: 50_000 });
    expect(computeDiscount(fixed, 30_000)).toBe(30_000);
    expect(computeDiscount(fixed, 80_000)).toBe(50_000);
  });
});

describe('voucherProblem', () => {
  const now = new Date('2026-12-08T10:00:00Z');

  it('accepts a usable voucher', () => {
    expect(voucherProblem(voucher({ minOrderAmount: 100 }), 100, now)).toBeNull();
  });

  it.each([
    [{ isActive: false }, 'đang tắt'],
    [{ startsAt: new Date('2026-12-09T00:00:00Z') }, 'chưa đến ngày'],
    [{ endsAt: new Date('2026-12-07T00:00:00Z') }, 'hết hạn'],
    [{ usageLimit: 2, usedCount: 2 }, 'hết lượt'],
    [{ minOrderAmount: 200_000 }, 'mức tối thiểu 200.000đ'],
  ])('rejects %o', (over, message) => {
    expect(voucherProblem(voucher(over), 100_000, now)).toContain(message);
  });
});
