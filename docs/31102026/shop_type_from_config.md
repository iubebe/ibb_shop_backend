# Shop type from config, no first-setup screen — 31/10/2026

Supersedes `30102026/shop_type_setup.md` and `30102026/shop_type_sync.md` (kept as the log of the earlier design).

## Decision
The shop type is a property of the deployment (one business per deployment, one `envs/<shop>` per shop), so it is the env var `SHOP_TYPE` (`food` | `flower`), not something the admin picks. Name and address already have an editor (`/shop` in ibb_sms), so the first-setup screen is gone.

## What changed
- `src/modules/branches/shop-type.config.ts`: `loadShopType(config)`; unset -> `null`, unknown value -> throws. `main.ts` calls it at boot so a typo stops the start.
- `GET /api/branch/public` -> `{ name, shopType }`; `GET /api/branch` also returns `shopType`. Only the name is cached in Redis (`branch:public`).
- `POST /guest/tables/:qrToken/orders` returns 403 while `SHOP_TYPE` is unset (`GuestService.createOrder`). Guest reads stay open.
- Removed: `shopType`/`setupCompletedAt` columns, the `ShopSetup` migration (it was only committed on `feat/layout-control`, never run on the dev DB), `POST /branch/setup`, `GET /branch/shop-types`, `ENABLED_SHOP_TYPES`.
- `.env.example`: `SHOP_TYPE=food`.

## Adding a type
Enum value in `src/database/enums.ts` -> guest layout + `KnownShopType` -> deploy backend and guest -> set `SHOP_TYPE` in that shop's release config.

## Pending
Not run against a live backend or browser. Changing a shop's type needs a redeploy.
