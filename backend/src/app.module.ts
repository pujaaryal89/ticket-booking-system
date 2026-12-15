import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module.js';
import databaseConfig from './config/database.config.js';
import { UsersModule } from './modules/users/users.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { TiersModule } from './modules/tiers/tiers.module.js';
import appConfig from './config/app.config.js';
import jwtConfig from './config/jwt.config.js';
import paymentConfig from './config/payment.config.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`src/config/.env.${process.env.NODE_ENV ?? 'local'}`, 'src/config/.env'],
      load: [appConfig, databaseConfig, jwtConfig, paymentConfig],
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    AuthModule,
    UsersModule,
    BookingsModule,
    TiersModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
