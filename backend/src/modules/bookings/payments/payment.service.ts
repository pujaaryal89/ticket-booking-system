import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import paymentConfig from '../../../config/payment.config.js';
import { Booking } from '../entities/booking.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { EsewaGateway } from './esewa.gateway.js';
import { KhaltiGateway } from './khalti.gateway.js';
import {
  type InitiatedPayment,
  type PaymentGateway,
  type PaymentInstructions,
  type VerifyResult,
} from './payment-gateway.js';

/** Picks the gateway for a booking and converts its amount to NPR paisa. */
@Injectable()
export class PaymentService {
  private readonly gateways: Record<PaymentMethod, PaymentGateway>;

  constructor(
    @Inject(paymentConfig.KEY)
    private readonly cfg: ConfigType<typeof paymentConfig>,
    esewa: EsewaGateway,
    khalti: KhaltiGateway,
  ) {
    this.gateways = {
      [PaymentMethod.ESEWA]: esewa,
      [PaymentMethod.KHALTI]: khalti,
    };
  }

  amountPaisa(booking: Booking): number {
    return Math.round(booking.amountCents * this.cfg.nprPerUsd);
  }

  initiate(booking: Booking, description: string): Promise<InitiatedPayment> {
    return this.gateways[booking.paymentMethod].initiate({
      bookingId: booking.id,
      amountPaisa: this.amountPaisa(booking),
      description,
    });
  }

  /** Browser instructions for a booking still waiting for payment. */
  instructions(booking: Booking): PaymentInstructions | null {
    if (!booking.gatewayTxnId) return null;
    return this.gateways[booking.paymentMethod].instructions(
      { txnId: booking.gatewayTxnId, paymentUrl: booking.gatewayPaymentUrl },
      this.amountPaisa(booking),
    );
  }

  /** Asks the gateway, and refuses a payment for the wrong amount. */
  async verify(booking: Booking): Promise<VerifyResult> {
    if (!booking.gatewayTxnId) {
      return { status: 'failed', reason: 'Payment was never started' };
    }
    const expected = this.amountPaisa(booking);
    const result = await this.gateways[booking.paymentMethod].verify(
      booking.gatewayTxnId,
      expected,
    );
    if (result.status === 'paid' && result.amountPaisa !== expected) {
      return {
        status: 'failed',
        reason: `Paid ${result.amountPaisa} paisa, expected ${expected}`,
      };
    }
    return result;
  }
}
