import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Order } from '../../database/entities/order.entity.js';
import { Voucher } from '../../database/entities/voucher.entity.js';
import { VoucherDiscountType } from '../../database/enums.js';
import type { VoucherDto } from './dto/voucher.dto.js';
import { voucherProblem } from './voucher-rules.js';
import type { VoucherView } from './vouchers.types.js';

const DUPLICATE_CODE = '23505';

/** Admin management of discount vouchers, scoped to the user's branch. */
@Injectable()
export class VouchersService {
  constructor(
    @InjectRepository(Voucher) private readonly vouchers: Repository<Voucher>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
  ) {}

  async list(branchId: string): Promise<VoucherView[]> {
    const rows = await this.vouchers.find({
      where: { branchId },
      order: { createdAt: 'DESC' },
    });
    return rows.map(view);
  }

  /**
   * Vouchers that can be used right now. The order minimum is not applied here:
   * checkout shows those greyed out with the missing amount.
   */
  async listAvailable(branchId: string): Promise<VoucherView[]> {
    const rows = await this.vouchers.find({
      where: { branchId, isActive: true },
      order: { code: 'ASC' },
    });
    return rows.filter((v) => !voucherProblem(v, Infinity)).map(view);
  }

  async create(branchId: string, dto: VoucherDto): Promise<VoucherView> {
    const voucher = this.vouchers.create({ branchId, ...fields(dto) });
    return view(await this.save(voucher));
  }

  /** Edits apply to later checkouts; orders that already carry it keep their discount. */
  async update(branchId: string, id: string, dto: VoucherDto): Promise<VoucherView> {
    const voucher = await this.find(branchId, id);
    // `usedCount` is left out so an edit cannot overwrite a checkout happening now.
    const changes = fields(dto);
    await this.guardCode(() => this.vouchers.update(id, changes));
    return view({ ...voucher, ...changes });
  }

  async setActive(branchId: string, id: string, isActive: boolean): Promise<VoucherView> {
    const voucher = await this.find(branchId, id);
    await this.vouchers.update(id, { isActive });
    return view({ ...voucher, isActive });
  }

  /** Only unused vouchers can be deleted; used ones are part of order history. */
  async remove(branchId: string, id: string): Promise<void> {
    const voucher = await this.find(branchId, id);
    if (await this.orders.existsBy({ voucherId: id })) {
      throw new ConflictException('Voucher đã được dùng cho đơn hàng, hãy tắt thay vì xóa');
    }
    await this.vouchers.delete(voucher.id);
  }

  private async find(branchId: string, id: string): Promise<Voucher> {
    const voucher = await this.vouchers.findOneBy({ id, branchId });
    if (!voucher) throw new NotFoundException('Không tìm thấy voucher');
    return voucher;
  }

  private save(voucher: Voucher): Promise<Voucher> {
    return this.guardCode(() => this.vouchers.save(voucher));
  }

  private async guardCode<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        (err.driverError as { code?: string }).code === DUPLICATE_CODE
      ) {
        throw new ConflictException('Mã voucher này đã tồn tại');
      }
      throw err;
    }
  }
}

function fields(dto: VoucherDto) {
  const isPercent = dto.discountType === VoucherDiscountType.PERCENT;
  if (isPercent && dto.discountValue > 100) {
    throw new BadRequestException('Phần trăm giảm không được quá 100');
  }
  const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
  const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
  if (startsAt && endsAt && startsAt >= endsAt) {
    throw new BadRequestException('Ngày bắt đầu phải trước ngày kết thúc');
  }
  return {
    code: dto.code,
    name: dto.name,
    discountType: dto.discountType,
    discountValue: dto.discountValue,
    maxDiscount: isPercent ? (dto.maxDiscount ?? null) : null,
    minOrderAmount: dto.minOrderAmount ?? 0,
    startsAt,
    endsAt,
    usageLimit: dto.usageLimit ?? null,
  };
}

function view(v: Voucher): VoucherView {
  return {
    id: v.id,
    code: v.code,
    name: v.name,
    discountType: v.discountType,
    discountValue: v.discountValue,
    maxDiscount: v.maxDiscount,
    minOrderAmount: v.minOrderAmount ?? 0,
    startsAt: v.startsAt,
    endsAt: v.endsAt,
    usageLimit: v.usageLimit,
    usedCount: v.usedCount ?? 0,
    isActive: v.isActive ?? true,
  };
}
