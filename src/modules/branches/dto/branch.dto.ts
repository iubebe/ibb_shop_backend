import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

import { ShopType } from '../../../database/enums.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateBranchDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  /** Empty string clears the address. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  address?: string;
}

/** First setup: pick the shop type (decides the guest layout) and name the shop. */
export class SetupBranchDto extends UpdateBranchDto {
  @IsEnum(ShopType)
  shopType: ShopType;
}
