import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { BookingsService } from './bookings.service.js';
import { Booking } from './entities/booking.entity.js';
import { BookingStatus } from './enums/booking-status.enum.js';

// After this long, a pending booking is checked with its gateway: confirmed if
// it was paid after all, expired if the gateway says it was not.
export const PENDING_EXPIRY_MINUTES = 15;
// Khalti links live 60 minutes. Past this, expire even if the gateway still
// says "in progress" so tickets are never held forever.
export const PENDING_HARD_LIMIT_MINUTES = 90;
const BATCH_SIZE = 50;

@Injectable()
export class BookingCleanupJob {
  private readonly logger = new Logger(BookingCleanupJob.name);
  private running = false;

  constructor(
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    private readonly bookingsService: BookingsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireStaleBookings(): Promise<void> {
    // Gateway calls can be slow: never let two runs overlap.
    if (this.running) return;
    this.running = true;
    try {
      const now = Date.now();
      const stale = await this.bookings.find({
        where: {
          status: BookingStatus.PENDING,
          createdAt: LessThan(new Date(now - PENDING_EXPIRY_MINUTES * 60_000)),
        },
        order: { createdAt: 'ASC' },
        take: BATCH_SIZE,
      });

      let settled = 0;
      for (const booking of stale) {
        const force =
          booking.createdAt.getTime() <
          now - PENDING_HARD_LIMIT_MINUTES * 60_000;
        // Each transition is guarded by status = 'pending', so racing with a
        // callback for the same booking is safe.
        const after = await this.bookingsService.reconcileStale(booking, force);
        if (after.status !== BookingStatus.PENDING) settled += 1;
      }
      if (settled) this.logger.log(`Settled ${settled} stale booking(s)`);
    } finally {
      this.running = false;
    }
  }
}
