# Vouchers at checkout

Date: 2026-12-08

## Done

- Module `src/modules/vouchers/` (rules in `voucher-rules.ts`), entity `voucher.entity.ts`.
- Admin: `GET/POST /api/vouchers`, `PUT/PATCH/DELETE /api/vouchers/:id`.
- Admin, staff: `GET /api/vouchers/available`, `PUT/DELETE /api/orders/:orderId/voucher`.
- Orders gain `voucherId`, `voucherCode`, `discountAmount`. Migration `1793100000000-Vouchers.ts`.

## Decisions

- `orders.total` stays the amount payable, so revenue, finance, customer spend and the transfer QR need no change. Subtotal = `total + discountAmount`.
- The voucher is attached before payment, so the QR and provisional bill show the discounted amount.
- A use is counted at payment, under a row lock. Payment is refused (409) if the voucher has since expired, run out or been turned off.
- Editing a voucher does not change orders that carry it, except that adding items recalculates the discount with the current rule.
- A voucher referenced by any order cannot be deleted, only turned off.
- Cashiers cannot apply or remove vouchers (not requested); they can take payment on an order that has one.

## Verified

Unit tests, build, lint. On a throwaway DB: migration run/revert/run, service flow, 10 concurrent payments against a limit of 3 (3 succeeded), and the admin and staff UI flow in a 390px browser.

## Pending

- Run the migration on the dev and production databases; release and version bump in `ibb_shop_release`.
- Dashboard top-product revenue is still before discount.
- `ibb_shop_pos` and `ibb_shop_guest` show the discounted total but no voucher line.

## Update: Vietnamese error messages

Messages from `orders.service.ts` and the vouchers module are now in Vietnamese. This replaces the "shown in English" note in the `ibb_sms` doc for these two. Other modules and default validator messages are still English.
