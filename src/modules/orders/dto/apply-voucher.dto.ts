import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { normalizeCode } from '../../vouchers/dto/voucher.dto.js';

export class ApplyVoucherDto {
  @Transform(normalizeCode)
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  code: string;
}
