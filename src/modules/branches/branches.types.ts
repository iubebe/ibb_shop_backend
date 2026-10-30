import type { ShopType } from '../../database/enums.js';

export interface BranchView {
  id: string;
  name: string;
  address: string | null;
  /** Null until the first setup. */
  shopType: ShopType | null;
  setupCompleted: boolean;
}

/** What the guest app and the login page may see before sign-in. */
export interface PublicBranchView {
  name: string;
  shopType: ShopType | null;
  setupCompleted: boolean;
}
