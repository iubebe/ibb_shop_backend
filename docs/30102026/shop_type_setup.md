# Shop type and first setup — 30/10/2026

## What was done
- `branches` gets `shopType` (enum `ShopType`: `food`, `flower`, nullable) and `setupCompletedAt` (nullable). Migration `1793100000000-ShopSetup` (hand-written, not yet run anywhere). No backfill: existing shops stay "not set up", so their admin gets the setup screen on next login.
- `POST /api/branch/setup` (admin): `{ shopType, name, address? }`; sets the name/type and `setupCompletedAt` (kept on reruns). Busts the guest menu cache and the public cache.
- `GET /api/branch/public` now returns `{ name, shopType, setupCompleted }`. Redis key renamed `branch:public-name` -> `branch:public` so old-shaped cache entries are never read.
- `GET /api/branch` returns `shopType` and `setupCompleted` too.
- Code: `src/modules/branches/`, `src/database/enums.ts`, `src/database/entities/branch.entity.ts`.

## Decisions
- Setup can be rerun by the admin (changes the layout); only the first run sets `setupCompletedAt`.
- `POST /guest/tables/:qrToken/orders` returns 403 until the shop is set up (`GuestService.createOrder`). Guest reads stay open; the guest app shows "Coming Soon" via the public endpoint.

## Next
- Run the migration on dev DB, then try the flow end to end.
- UI to change shop type later from the Shop page (ibb_sms) is not built.
- Bump versions in `ibb_shop_release` when released (backend, sms, guest together).
