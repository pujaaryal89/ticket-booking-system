import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';

// Must be much longer than the payment delay so live payments are never expired.
export const PENDING_EXPIRY_MINUTES = 10;

@Injectable()
export class BookingCleanupJob {
  private readonly logger = new Logger(BookingCleanupJob.name);

  constructor(private readonly dataSource: DataSource) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireStaleBookings(): Promise<void> {
    // One statement: expiring bookings and returning their stock happen together,
    // so a crash cannot leave them out of step. `status = 'pending'` guards
    // against racing with finalize().
    const rows: unknown[] = await this.dataSource.query(
      `WITH expired AS (
         UPDATE bookings
            SET status = 'expired', updated_at = now()
          WHERE status = 'pending'
            AND created_at < now() - make_interval(mins => $1)
        RETURNING tier_id, quantity
       ), released AS (
         UPDATE tiers t
            SET available = t.available + e.qty
           FROM (SELECT tier_id, SUM(quantity)::int AS qty FROM expired GROUP BY tier_id) e
          WHERE t.id = e.tier_id
        RETURNING t.id
       )
       SELECT id FROM released`,
      [PENDING_EXPIRY_MINUTES],
    );
    if (rows.length)
      this.logger.log(`Expired stale bookings across ${rows.length} tier(s)`);
  }
}
