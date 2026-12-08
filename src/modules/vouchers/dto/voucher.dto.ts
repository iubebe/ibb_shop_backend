import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { VoucherDiscountType } from '../../../database/enums.js';

const MAX_VND = 1_000_000_000;

export const normalizeCode = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Create and full edit: an omitted optional field means "no limit". */
export class VoucherDto {
  @Transform(normalizeCode)
  @Matches(/^[A-Z0-9_-]{3,32}$/, {
    message: 'Mã voucher gồm 3-32 chữ không dấu, số, "-" hoặc "_"',
  })
  code: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsEnum(VoucherDiscountType)
  discountType: VoucherDiscountType;

  /** Percent (1-100) or VND, per `discountType`. */
  @IsInt()
  @Min(1)
  @Max(MAX_VND)
  discountValue: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_VND)
  maxDiscount?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_VND)
  minOrderAmount?: number;

  @IsOptional()
  @IsISO8601()
  startsAt?: string | null;

  @IsOptional()
  @IsISO8601()
  endsAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  usageLimit?: number | null;
}

export class SetVoucherActiveDto {
  @IsBoolean()
  isActive: boolean;
}
