# Keeping ShopType in sync — 30/10/2026

Follow-up to `shop_type_setup.md`.

## What was done
- Backend owns the list: `src/modules/branches/shop-types.ts` (catalog with label/description) and `GET /api/branch/shop-types` (admin). `ENABLED_SHOP_TYPES` (comma separated, empty = all) limits it; `POST /branch/setup` rejects a type that is not enabled.
- `ibb_shop_release`: `ENABLED_SHOP_TYPES` added to `deployment/docker-compose.yml` and `envs/{prod,staging,flora}/config.env` (empty). Local env file not touched.
- `ibb_sms`: setup page renders options from the endpoint; only the icon map is local (`features/setup/shop-types.ts`).
- `ibb_shop_guest`: API `shopType` is a `string`; `getLayout()` in `src/layouts/registry.ts` returns undefined for a type without a layout and `App.tsx` then shows Coming Soon. `KnownShopType` keeps the compile-time check that every known type has a layout.

## Adding a type now
1. Backend: enum value + migration (`ALTER TYPE ... ADD VALUE`) + catalog row.
2. Guest: `KnownShopType` + layout + registry entry. sms: optionally an icon.
3. Deploy backend, guest, sms; then add the type to `ENABLED_SHOP_TYPES` in the release config and redeploy the backend.

## Pending
- Build-time drift check of API types (OpenAPI generation) not done.
- Not run against a real backend/browser yet.
