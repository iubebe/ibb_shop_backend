import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { REDIS_KEY } from '../../constants/redis-key.constants.js';
import { Branch } from '../../database/entities/branch.entity.js';
import { RedisService } from '../../redis/redis.service.js';
import { GuestService } from '../guest/guest.service.js';
import type { BranchView, PublicBranchView } from './branches.types.js';
import type { UpdateBranchDto } from './dto/branch.dto.js';
import { loadShopType } from './shop-type.config.js';

/** Public shop name cache TTL: 30 minutes (also dropped on rename). */
const PUBLIC_NAME_CACHE_TTL_SECONDS = 30 * 60;

/** The caller's own branch = the shop's name and address. One business per deployment. */
@Injectable()
export class BranchesService {
  constructor(
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    private readonly guest: GuestService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  async get(branchId: string): Promise<BranchView> {
    return this.toView(await this.find(branchId));
  }

  /** One business per deployment, so the latest updated branch is the shop. No address or id. */
  async getPublic(): Promise<PublicBranchView> {
    // The type comes from config, so only the name is cached.
    const shopType = loadShopType(this.config);
    const cached = await this.redis.getJson<{ name: string }>(REDIS_KEY.BRANCH_PUBLIC);
    if (cached) return { name: cached.name, shopType };

    const [branch] = await this.branches.find({ order: { updatedAt: 'DESC' }, take: 1 });
    if (!branch) throw new NotFoundException('Branch not found');
    await this.redis.setJson(REDIS_KEY.BRANCH_PUBLIC, { name: branch.name }, PUBLIC_NAME_CACHE_TTL_SECONDS);
    return { name: branch.name, shopType };
  }

  async update(branchId: string, dto: UpdateBranchDto): Promise<BranchView> {
    const branch = await this.find(branchId);
    branch.name = dto.name;
    if (dto.address !== undefined) branch.address = dto.address || null;
    const saved = await this.branches.save(branch);
    // The guest menu and the public name both embed the shop name.
    await this.guest.revalidateMenuCache(branchId);
    await this.redis.del(REDIS_KEY.BRANCH_PUBLIC);
    return this.toView(saved);
  }

  private async find(branchId: string): Promise<Branch> {
    const branch = await this.branches.findOneBy({ id: branchId });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  private toView(b: Branch): BranchView {
    return { id: b.id, name: b.name, address: b.address, shopType: loadShopType(this.config) };
  }
}
