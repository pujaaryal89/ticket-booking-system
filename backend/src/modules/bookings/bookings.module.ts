import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingsService } from './bookings.service.js';
import { BookingsController } from './bookings.controller.js';
import { Booking } from './entities/booking.entity.js';
import { Tier } from '../tiers/entities/tier.entity.js';
import { BookingCleanupJob } from './booking-cleanup.job.js';
import { PaymentService } from './payments/payment.service.js';
import { EsewaGateway } from './payments/esewa.gateway.js';
import { KhaltiGateway } from './payments/khalti.gateway.js';
import { PaymentCallbackController } from './payments/payment-callback.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([Booking, Tier])],
  controllers: [BookingsController, PaymentCallbackController],
  providers: [
    BookingsService,
    PaymentService,
    EsewaGateway,
    KhaltiGateway,
    BookingCleanupJob,
  ],
})
export class BookingsModule {}
