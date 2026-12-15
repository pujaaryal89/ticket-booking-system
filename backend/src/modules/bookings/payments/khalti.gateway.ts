import { Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import paymentConfig from '../../../config/payment.config.js';
import {
  fetchWithTimeout,
  GatewayError,
  type InitiatedPayment,
  type PaymentGateway,
  type PaymentInstructions,
  type PaymentRequest,
  type VerifyResult,
} from './payment-gateway.js';

/** Khalti KPG-2 (ePayment): server-side initiate, then redirect to payment_url. */
@Injectable()
export class KhaltiGateway implements PaymentGateway {
  private readonly logger = new Logger(KhaltiGateway.name);

  constructor(
    @Inject(paymentConfig.KEY)
    private readonly cfg: ConfigType<typeof paymentConfig>,
  ) {}

  async initiate(req: PaymentRequest): Promise<InitiatedPayment> {
    const { status, body } = await this.post('/epayment/initiate/', {
      return_url: `${this.cfg.publicApiUrl}/payments/khalti/return`,
      website_url: this.cfg.frontendUrl,
      amount: req.amountPaisa, // Khalti wants paisa; minimum 1000 (Rs 10)
      purchase_order_id: `booking-${req.bookingId}`,
      purchase_order_name: req.description,
    });
    const pidx = body.pidx as string | undefined;
    const url = body.payment_url as string | undefined;
    if (status !== 200 || !pidx || !url) {
      throw new GatewayError(
        `Khalti initiate failed (${status}): ${JSON.stringify(body)}`,
      );
    }
    return { txnId: pidx, paymentUrl: url };
  }

  instructions(txn: InitiatedPayment): PaymentInstructions | null {
    return txn.paymentUrl ? { type: 'redirect', url: txn.paymentUrl } : null;
  }

  async verify(pidx: string): Promise<VerifyResult> {
    // Lookup answers 400 (not only 200) for "Expired" and "User canceled",
    // with the status in the body, so read the body either way.
    const { status, body } = await this.post('/epayment/lookup/', { pidx });
    const state = body.status as string | undefined;

    switch (state) {
      case 'Completed':
        return {
          status: 'paid',
          reference: String(body.transaction_id ?? pidx),
          amountPaisa: Number(body.total_amount),
        };
      case 'Initiated':
      case 'Pending':
        return { status: 'pending' };
      case 'Expired':
      case 'User canceled':
      case 'Refunded':
      case 'Partially Refunded':
        return { status: 'failed', reason: `Khalti status ${state}` };
      default:
        throw new GatewayError(
          `Khalti lookup failed (${status}): ${JSON.stringify(body)}`,
        );
    }
  }

  private async post(
    path: string,
    payload: object,
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    if (!this.cfg.khalti.secretKey) {
      throw new GatewayError('KHALTI_SECRET_KEY is not set');
    }
    const res = await fetchWithTimeout(
      `${this.cfg.khalti.baseUrl}${path}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Key ${this.cfg.khalti.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      },
      this.cfg.timeoutMs,
    );
    const body = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (res.status >= 500) {
      this.logger.warn(`Khalti ${path} returned ${res.status}`);
    }
    return { status: res.status, body };
  }
}
