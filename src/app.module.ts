import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HealthController } from './health/health.controller.js';
import { EventsGateway } from './events/events.gateway.js';
import { LoggerModule } from './logger/logger.module.js';
import { VersionModule } from './version/version.module.js';
import { RedisModule } from './redis/redis.module.js';
import { S3Module } from './s3/s3.module.js';
import { ThrottleModule } from './throttle/throttle.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { GuestModule } from './modules/guest/guest.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { FinanceModule } from './modules/finance/finance.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { AttendanceModule } from './modules/attendance/attendance.module.js';
import { TablesModule } from './modules/tables/tables.module.js';
import { StaffSchedulesModule } from './modules/staff-schedules/staff-schedules.module.js';
import { PaymentQrCodesModule } from './modules/payment-qr-codes/payment-qr-codes.module.js';
import { BranchesModule } from './modules/branches/branches.module.js';
import { StockModule } from './modules/stock/stock.module.js';
import { WifiModule } from './modules/wifi/wifi.module.js';
import { VouchersModule } from './modules/vouchers/vouchers.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule,
    DatabaseModule,
    RedisModule,
    S3Module,
    ThrottleModule,
    AuthModule,
    GuestModule,
    CustomersModule,
    OrdersModule,
    PaymentQrCodesModule,
    CategoriesModule,
    DashboardModule,
    FinanceModule,
    ProductsModule,
    UsersModule,
    AttendanceModule,
    TablesModule,
    BranchesModule,
    StaffSchedulesModule,
    StockModule,
    WifiModule,
    VouchersModule,
    VersionModule,
  ],
  controllers: [AppController, HealthController],
  providers: [AppService, EventsGateway],
})
export class AppModule {}
