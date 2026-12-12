import { TypeOrmModule } from '@nestjs/typeorm';
import { Module } from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { BookingsController } from './bookings.controller.js';
import { Booking } from './entities/booking.entity.js';
import { Tier } from '../tiers/entities/tier.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Booking, Tier])],

  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}
