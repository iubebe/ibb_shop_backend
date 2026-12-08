import type { ConfigService } from '@nestjs/config';
import { ShopType } from '../../database/enums.js';

/**
 * Env: SHOP_TYPE (food | flower). It picks the guest layout for the whole
 * deployment. Unset = not configured (guests see "coming soon", orders are
 * refused); an unknown value throws so a typo stops the boot.
 */
export function loadShopType(config: ConfigService): ShopType | null {
  const raw = config.get<string>('SHOP_TYPE')?.trim().toLowerCase();
  if (!raw) return null;
  const known = Object.values(ShopType) as string[];
  if (!known.includes(raw)) {
    throw new Error(`SHOP_TYPE "${raw}" is not one of: ${known.join(', ')}`);
  }
  return raw as ShopType;
}
