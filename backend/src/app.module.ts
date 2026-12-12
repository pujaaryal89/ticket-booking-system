import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module.js';
import databaseConfig from './config/database.config.js';
import { UsersModule } from './modules/users/users.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { TiersModule } from './modules/tiers/tiers.module.js';
import appConfig from './config/app.config.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'local'}`, '.env'],
      load: [appConfig, databaseConfig],
    }),
    DatabaseModule,
    UsersModule,
    BookingsModule,
    TiersModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
