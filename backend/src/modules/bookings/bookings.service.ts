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
import { PaymentService } from './payments/payment.service.js';
import { type VerifyResult } from './payments/payment-gateway.js';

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
   *       -> start payment at the gateway (no transaction).
   * The booking stays PENDING until the gateway redirects the user back and
   * settle() verifies the payment, or the cleanup job gives up on it.
   */
  async create(userId: number, dto: CreateBookingDto, key: string) {
    // step 0: a retry with the same key returns the original result.
    const existing = await this.bookings.findOneBy({ idempotencyKey: key });
    if (existing) return this.assertSameRequest(existing, userId, dto);

    let reserved: { booking: Booking; tierName: string };
    try {
      reserved = await this.reserve(userId, dto, key);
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

    const { booking, tierName } = reserved;
    return this.startPayment(booking, `${booking.quantity} x ${tierName}`);
  }

  /**
   * Called from the gateway callbacks: find the booking by the gateway's id,
   * ask the gateway what happened, and settle the booking.
   */
  async settleByGatewayTxn(txnId: string): Promise<Booking> {
    const booking = await this.bookings.findOneBy({ gatewayTxnId: txnId });
    if (!booking) throw new NotFoundException('Unknown payment');
    return this.settle(booking);
  }

  /**
   * Confirms or fails a PENDING booking from the gateway's answer.
   * `confirmOnly` is for polling (GET /bookings/:id): the user may still be on
   * the gateway's page, where eSewa answers NOT_FOUND until they pay, so a
   * poll may confirm a booking but never fail it. Only a callback (the user
   * came back) or the cleanup job (time ran out) may fail it.
   */
  async settle(booking: Booking, confirmOnly = false): Promise<Booking> {
    if (booking.status !== BookingStatus.PENDING) return booking;

    let result: VerifyResult;
    try {
      result = await this.payment.verify(booking);
    } catch (err) {
      // Gateway down: keep it PENDING, the cleanup job will ask again.
      this.logger.error(
        `Verify failed for booking ${booking.id}`,
        err as Error,
      );
      return booking;
    }

    if (result.status === 'paid') {
      return this.transition(
        booking,
        BookingStatus.CONFIRMED,
        result.reference,
      );
    }
    if (result.status === 'failed' && !confirmOnly) {
      this.logger.log(`Booking ${booking.id} payment failed: ${result.reason}`);
      return this.transition(booking, BookingStatus.FAILED);
    }
    return booking; // still pending at the gateway
  }

  /**
   * Cleanup job: a booking pending for too long. Confirm it if it was paid
   * after all; expire it if the gateway says it was not; leave it alone while
   * the gateway still has it in progress, unless `force` (hard deadline).
   */
  async reconcileStale(booking: Booking, force: boolean): Promise<Booking> {
    let result: VerifyResult;
    try {
      result = await this.payment.verify(booking);
    } catch (err) {
      this.logger.error(
        `Verify failed for booking ${booking.id}`,
        err as Error,
      );
      result = { status: 'pending' };
    }

    if (result.status === 'paid') {
      return this.transition(
        booking,
        BookingStatus.CONFIRMED,
        result.reference,
      );
    }
    if (result.status === 'failed' || force) {
      return this.transition(booking, BookingStatus.EXPIRED);
    }
    return booking;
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
  ): Promise<{ booking: Booking; tierName: string }> {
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
        .returning('price_cents, name')
        .execute();
      if (!res.affected) {
        // Nothing updated: either the tier does not exist or stock is short.
        const tier = await manager.findOne(Tier, { where: { id: tierId } });
        if (!tier) throw new NotFoundException(`Tier ${tierId} not found`);
        throw new ConflictException('Not enough tickets available');
      }
      // Price read from the locked row, not from a separate (stale) read.
      // `raw` uses DB column names.
      const row = (res.raw as Array<{ price_cents: number; name: string }>)[0];
      const priceCents = Number(row.price_cents);
      // If this insert fails, the transaction rolls back the decrement too.
      const booking = await manager.save(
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
      return { booking, tierName: row.name };
    });
  }

  /**
   * Asks the gateway to open a payment and stores its id on the booking.
   * Runs outside any transaction, so no row lock is held while we wait.
   * If the gateway refuses or is down, the booking fails and stock returns.
   */
  private async startPayment(
    booking: Booking,
    description: string,
  ): Promise<Booking> {
    try {
      const txn = await this.payment.initiate(booking, description);
      await this.bookings.update(
        { id: booking.id, status: BookingStatus.PENDING },
        { gatewayTxnId: txn.txnId, gatewayPaymentUrl: txn.paymentUrl },
      );
      return this.bookings.findOneByOrFail({ id: booking.id });
    } catch (err) {
      this.logger.error(
        `Could not start payment for booking ${booking.id}`,
        err as Error,
      );
      return this.transition(booking, BookingStatus.FAILED);
    }
  }

  /**
   * TX 2: move the booking out of PENDING exactly once.
   * Every transition is guarded by `status = 'pending'`: a callback, a page
   * reload and the cleanup job can all race here, and only the first one
   * changes anything. Stock goes back only when this call made the change.
   */
  private async transition(
    booking: Booking,
    to: BookingStatus.CONFIRMED | BookingStatus.FAILED | BookingStatus.EXPIRED,
    reference: string | null = null,
  ): Promise<Booking> {
    await this.dataSource.transaction(async (manager) => {
      const where = { id: booking.id, status: BookingStatus.PENDING };

      if (to === BookingStatus.CONFIRMED) {
        const res = await manager.update(Booking, where, {
          status: BookingStatus.CONFIRMED,
          paymentReference: reference,
        });
        if (!res.affected) {
          const now = await manager.findOneBy(Booking, { id: booking.id });
          if (now?.status !== BookingStatus.CONFIRMED) {
            // Paid, but the booking had already expired or failed. Needs a refund.
            this.logger.warn(
              `Booking ${booking.id} paid (${reference}) but already ${now?.status}: refund needed`,
            );
          }
        }
        return;
      }

      const res = await manager.update(Booking, where, { status: to });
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
