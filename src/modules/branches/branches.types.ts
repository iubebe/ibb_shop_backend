import type { ShopType } from '../../database/enums.js';

export interface BranchView {
  id: string;
  name: string;
  address: string | null;
  /** From the `SHOP_TYPE` config; null when not configured. */
  shopType: ShopType | null;
}

/** What the guest app and the login page may see before sign-in. */
export interface PublicBranchView {
  name: string;
  /** Null = not configured: the guest app shows "coming soon". */
  shopType: ShopType | null;
}
