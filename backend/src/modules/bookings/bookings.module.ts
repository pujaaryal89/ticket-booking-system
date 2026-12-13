import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingsService } from './bookings.service.js';
import { BookingsController } from './bookings.controller.js';
import { Booking } from './entities/booking.entity.js';
import { Tier } from '../tiers/entities/tier.entity.js';
import { PaymentService } from './payment.service.js';
import { BookingCleanupJob } from './booking-cleanup.job.js';

@Module({
  imports: [TypeOrmModule.forFeature([Booking, Tier])],
  controllers: [BookingsController],
  providers: [BookingsService, PaymentService, BookingCleanupJob],
})
export class BookingsModule {}
