import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../../database/entities/order.entity.js';
import { Voucher } from '../../database/entities/voucher.entity.js';
import { VouchersController } from './vouchers.controller.js';
import { VouchersService } from './vouchers.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Voucher, Order])],
  controllers: [VouchersController],
  providers: [VouchersService],
})
export class VouchersModule {}
