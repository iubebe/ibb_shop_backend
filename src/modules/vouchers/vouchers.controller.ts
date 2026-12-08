import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import type { AuthUser } from '../../auth/auth.types.js';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { UserRole } from '../../database/enums.js';
import { SetVoucherActiveDto, VoucherDto } from './dto/voucher.dto.js';
import { VouchersService } from './vouchers.service.js';

@Roles(UserRole.ADMIN)
@Controller('vouchers')
export class VouchersController {
  constructor(private readonly vouchers: VouchersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.vouchers.list(user.branchId);
  }

  /** For the checkout picker. */
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @Get('available')
  listAvailable(@CurrentUser() user: AuthUser) {
    return this.vouchers.listAvailable(user.branchId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: VoucherDto) {
    return this.vouchers.create(user.branchId, dto);
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoucherDto,
  ) {
    return this.vouchers.update(user.branchId, id, dto);
  }

  @Patch(':id')
  setActive(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetVoucherActiveDto,
  ) {
    return this.vouchers.setActive(user.branchId, id, dto.isActive);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.vouchers.remove(user.branchId, id);
  }
}
