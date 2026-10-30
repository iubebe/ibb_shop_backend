import { Column, Entity } from 'typeorm';
import { ShopType } from '../enums.js';
import { BaseEntity } from './base.entity.js';

@Entity('branches')
export class Branch extends BaseEntity {
  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  address: string | null;

  /** Null until the admin runs the first setup. */
  @Column({ type: 'enum', enum: ShopType, nullable: true })
  shopType: ShopType | null;

  /** Null until the admin runs the first setup; the guest app shows "coming soon" while null. */
  @Column({ type: 'timestamptz', nullable: true })
  setupCompletedAt: Date | null;
}
