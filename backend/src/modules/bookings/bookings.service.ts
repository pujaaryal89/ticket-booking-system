import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Tier } from '../tiers/entities/tier.entity.js';
import { Booking } from './entities/booking.entity.js';
import { BookingStatus } from './enums/booking-status.enum.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { PaymentService, type ChargeResult } from './payment.service.js';

const IDEMPOTENCY_CONSTRAINT = 'UQ_bookings_idempotency_key';

// Works with both TypeORM error shapes (driverError wrapper or flat).
function isUniqueViolation(err: unknown, constraint: string): boolean {
  const e = err as {
    code?: string;
    constraint?: string;
    driverError?: { code?: string; constraint?: string };
  };
  const code = e?.driverError?.code ?? e?.code;
  const name = e?.driverError?.constraint ?? e?.constraint;
  return code === '23505' && name === constraint;
}
@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    private readonly payment: PaymentService,
  ) {}

  /**
   * Flow: idempotency check -> TX1 reserve stock + PENDING booking
   *       -> payment (no transaction) -> TX2 confirm or fail+release stock.
   */
  async create(userId: number, dto: CreateBookingDto, key: string) {
    // step 0: a retry with the same key returns the original result.
    const existing = await this.bookings.findOneBy({ idempotencyKey: key });
    if (existing) return this.assertSameRequest(existing, userId, dto);

    let booking: Booking;
    try {
      booking = await this.reserve(userId, dto, key);
    } catch (err) {
      // Two identical requests raced past the lookup above. The unique index
      // let only one insert win; this transaction rolled back, which also
      // undid its stock decrement. Return the winner's booking instead.
      if (isUniqueViolation(err, IDEMPOTENCY_CONSTRAINT)) {
        const winner = await this.bookings.findOneByOrFail({
          idempotencyKey: key,
        });
        return this.assertSameRequest(winner, userId, dto);
      }
      throw err;
    }

    // Step 2: outside any transaction, so no row lock is held while we wait.
    let result: ChargeResult;
    try {
      result = await this.payment.charge(
        booking.amountCents,
        booking.paymentMethod,
      );
    } catch (err) {
      this.logger.error(
        `Payment threw for booking ${booking.id}`,
        err as Error,
      );
      result = { ok: false, reason: 'Payment error' };
    }

    return this.finalize(booking, result);
  }

  /**
   * One page of the caller's own bookings, newest first, plus the total count.
   * userId comes from the JWT, so a user can never list someone else's
   * bookings. Offset paging is fine for a per-user list (a user has few
   * bookings); id breaks ties so rows never repeat or vanish between pages.
   */
  findPageForUser(
    userId: number,
    page: number,
    limit: number,
  ): Promise<[Booking[], number]> {
    return this.bookings.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  async findOne(id: number, userId: number): Promise<Booking> {
    const booking = await this.bookings.findOneBy({ id, userId });
    if (!booking) throw new NotFoundException(`Booking ${id} not found`);
    return booking;
  }

  // Same key + same request -> return the stored booking.
  // Same key + different request -> client bug, reject.
  private assertSameRequest(
    existing: Booking,
    userId: number,
    dto: CreateBookingDto,
  ): Booking {
    const same =
      existing.userId === userId &&
      existing.tierId === dto.tierId &&
      existing.quantity === dto.quantity &&
      existing.paymentMethod === dto.paymentMethod;
    if (!same) {
      throw new UnprocessableEntityException(
        'Idempotency-Key was already used with a different request',
      );
    }
    return existing;
  }

  /**
   * TX 1: reserve stock and create the PENDING booking atomically.
   *
   * CONCURRENCY: a single conditional UPDATE does check-and-decrement.
   * Postgres takes a row lock on the tier row. A concurrent request for the
   * same tier blocks until we commit, then (under the default READ COMMITTED
   * isolation) re-evaluates `available >= :qty` against the NEWEST committed
   * row. So two buyers can never both take the last tickets: the loser sees
   * 0 affected rows. No SERIALIZABLE and no SELECT ... FOR UPDATE needed.
   * The DB CHECK (available >= 0) is a second safety net.
   * The lock is held only for this short transaction (never during payment).
   */

  private async reserve(
    userId: number,
    dto: CreateBookingDto,
    key: string,
  ): Promise<Booking> {
    const { tierId, quantity, paymentMethod } = dto;

    return this.dataSource.transaction(async (manager) => {
      const res = await manager
        .createQueryBuilder()
        .update(Tier)
        .set({ available: () => 'available - :quantity' })
        .where('id=:tierId AND available >=:quantity', {
          tierId,
          quantity,
        })
        .returning('price_cents')
        .execute();
      if (!res.affected) {
        // Nothing updated: either the tier does not exist or stock is short.
        const tier = await manager.findOne(Tier, { where: { id: tierId } });
        if (!tier) throw new NotFoundException(`Tier ${tierId} not found`);
        throw new ConflictException('Not enough tickets available');
      }
      // Price read from the locked row, not from a separate (stale) read.
      // `raw` uses DB column names.
      const priceCents = Number(
        (res.raw as Array<{ price_cents: number }>)[0].price_cents,
      );
      // If this insert fails, the transaction rolls back the decrement too.
      return manager.save(
        manager.create(Booking, {
          userId,
          tierId,
          quantity,
          amountCents: quantity * priceCents,
          status: BookingStatus.PENDING,
          paymentMethod,
          paymentReference: null,
          idempotencyKey: key,
        }),
      );
    });
  }

  /**
   * TX 2: move the booking out of PENDING exactly once.
   * Every transition is guarded by `status = 'pending'`, so if the cleanup job
   * already expired this booking we match 0 rows and must NOT touch stock again.
   */
  private async finalize(
    booking: Booking,
    result: ChargeResult,
  ): Promise<Booking> {
    await this.dataSource.transaction(async (manager) => {
      const where = { id: booking.id, status: BookingStatus.PENDING };

      if (result.ok) {
        const res = await manager.update(Booking, where, {
          status: BookingStatus.CONFIRMED,
          paymentReference: result.reference,
        });
        if (!res.affected) {
          // Paid, but the booking expired while payment was running. Needs a refund.
          this.logger.warn(
            `Booking ${booking.id} paid (${result.reference}) but already expired: refund needed`,
          );
        }
        return;
      }

      const res = await manager.update(Booking, where, {
        status: BookingStatus.FAILED,
      });
      if (res.affected) {
        // Give the stock back, in the same transaction as the status change.
        await manager.increment(
          Tier,
          { id: booking.tierId },
          'available',
          booking.quantity,
        );
      }
    });

    return this.bookings.findOneByOrFail({ id: booking.id });
  }
}
