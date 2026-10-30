import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { REDIS_KEY } from '../../constants/redis-key.constants.js';
import { Branch } from '../../database/entities/branch.entity.js';
import { RedisService } from '../../redis/redis.service.js';
import { GuestService } from '../guest/guest.service.js';
import type { BranchView, PublicBranchView } from './branches.types.js';
import type { SetupBranchDto, UpdateBranchDto } from './dto/branch.dto.js';

/** Public shop info cache TTL: 30 minutes (also dropped on rename). */
const PUBLIC_NAME_CACHE_TTL_SECONDS = 30 * 60;

/** The caller's own branch = the shop's name and address. One business per deployment. */
@Injectable()
export class BranchesService {
  constructor(
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    private readonly guest: GuestService,
    private readonly redis: RedisService,
  ) {}

  async get(branchId: string): Promise<BranchView> {
    return toView(await this.find(branchId));
  }

  /** One business per deployment, so the latest updated branch is the shop. No address or id. */
  async getPublic(): Promise<PublicBranchView> {
    const cached = await this.redis.getJson<PublicBranchView>(REDIS_KEY.BRANCH_PUBLIC);
    if (cached) return cached;

    const [branch] = await this.branches.find({ order: { updatedAt: 'DESC' }, take: 1 });
    if (!branch) throw new NotFoundException('Branch not found');
    const view: PublicBranchView = {
      name: branch.name,
      shopType: branch.shopType,
      setupCompleted: branch.setupCompletedAt !== null,
    };
    await this.redis.setJson(REDIS_KEY.BRANCH_PUBLIC, view, PUBLIC_NAME_CACHE_TTL_SECONDS);
    return view;
  }

  async update(branchId: string, dto: UpdateBranchDto): Promise<BranchView> {
    const branch = await this.find(branchId);
    branch.name = dto.name;
    if (dto.address !== undefined) branch.address = dto.address || null;
    return this.saveAndRevalidate(branch);
  }

  async setup(branchId: string, dto: SetupBranchDto): Promise<BranchView> {
    const branch = await this.find(branchId);
    branch.name = dto.name;
    if (dto.address !== undefined) branch.address = dto.address || null;
    branch.shopType = dto.shopType;
    branch.setupCompletedAt ??= new Date();
    return this.saveAndRevalidate(branch);
  }

  private async saveAndRevalidate(branch: Branch): Promise<BranchView> {
    const saved = await this.branches.save(branch);
    // The guest menu and the public info both embed the shop name.
    await this.guest.revalidateMenuCache(branch.id);
    await this.redis.del(REDIS_KEY.BRANCH_PUBLIC);
    return toView(saved);
  }

  private async find(branchId: string): Promise<Branch> {
    const branch = await this.branches.findOneBy({ id: branchId });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }
}

function toView(b: Branch): BranchView {
  return {
    id: b.id,
    name: b.name,
    address: b.address,
    shopType: b.shopType,
    setupCompleted: b.setupCompletedAt !== null,
  };
}
