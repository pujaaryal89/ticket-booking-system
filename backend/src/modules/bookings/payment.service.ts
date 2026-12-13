import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { type ConfigType } from '@nestjs/config';
import appConfig from '../../config/app.config.js';
import { PaymentMethod } from './enums/payment-method.enum.js';

export type ChargeResult =
  { ok: true; reference: string } | { ok: false; reason: string };

@Injectable()
export class PaymentService {
  constructor(
    @Inject(appConfig.KEY) private readonly cfg: ConfigType<typeof appConfig>,
  ) {}

  // Simulated gateway. It runs OUTSIDE any DB transaction, so a slow provider
  // never holds a row lock.
  async charge(
    _amountCents: number,
    method: PaymentMethod,
  ): Promise<ChargeResult> {
    await new Promise((r) => setTimeout(r, 50 + Math.random() * 150));

    if (Math.random() < this.cfg.paymentFailureRate) {
      return { ok: false, reason: 'Payment declined' };
    }
    return {
      ok: true,
      reference: `${method.toUpperCase()}-${randomUUID().slice(0, 8)}`,
    };
  }
}
