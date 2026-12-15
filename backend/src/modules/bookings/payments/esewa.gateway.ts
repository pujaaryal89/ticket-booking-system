import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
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

/** Fields eSewa sends back (base64 JSON in `?data=`) after a payment. */
export interface EsewaCallbackData {
  transaction_code: string;
  status: string;
  total_amount: string;
  transaction_uuid: string;
  product_code: string;
  signed_field_names: string;
  signature: string;
}

/** eSewa ePay v2: a signed HTML form POSTed by the browser. */
@Injectable()
export class EsewaGateway implements PaymentGateway {
  constructor(
    @Inject(paymentConfig.KEY)
    private readonly cfg: ConfigType<typeof paymentConfig>,
  ) {}

  // Nothing to call: eSewa needs no server-side setup before the form post.
  // The uuid is ours; only letters, digits and hyphens are allowed.
  initiate(req: PaymentRequest): Promise<InitiatedPayment> {
    return Promise.resolve({
      txnId: `bk${req.bookingId}-${randomUUID()}`,
      paymentUrl: null,
    });
  }

  instructions(
    txn: InitiatedPayment,
    amountPaisa: number,
  ): Extract<PaymentInstructions, { type: 'form' }> {
    const total = toRupees(amountPaisa);
    const { productCode } = this.cfg.esewa;
    const api = this.cfg.publicApiUrl;
    return {
      type: 'form',
      url: this.cfg.esewa.formUrl,
      fields: {
        amount: total,
        tax_amount: '0',
        product_service_charge: '0',
        product_delivery_charge: '0',
        total_amount: total,
        transaction_uuid: txn.txnId,
        product_code: productCode,
        // eSewa appends `?data=...`, so the success URL has no query string.
        success_url: `${api}/payments/esewa/success`,
        // The uuid is in the path so the failure callback knows the booking.
        failure_url: `${api}/payments/esewa/failure/${txn.txnId}`,
        signed_field_names: 'total_amount,transaction_uuid,product_code',
        signature: this.sign(
          `total_amount=${total},transaction_uuid=${txn.txnId},product_code=${productCode}`,
        ),
      },
    };
  }

  /**
   * Decodes and checks the signature of the `data` eSewa redirects with.
   * Throws if it was tampered with. The status API is still the final word.
   */
  parseCallback(data: string): EsewaCallbackData {
    let parsed: EsewaCallbackData;
    try {
      parsed = JSON.parse(
        Buffer.from(data, 'base64').toString('utf8'),
      ) as EsewaCallbackData;
    } catch {
      throw new GatewayError('eSewa callback data is not valid base64 JSON');
    }
    const fields = (parsed.signed_field_names ?? '').split(',');
    const message = fields
      .map((f) => `${f}=${String(parsed[f as keyof EsewaCallbackData])}`)
      .join(',');
    const expected = Buffer.from(this.sign(message));
    const actual = Buffer.from(parsed.signature ?? '');
    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      throw new GatewayError('eSewa callback signature mismatch');
    }
    return parsed;
  }

  async verify(txnId: string, amountPaisa: number): Promise<VerifyResult> {
    const query = new URLSearchParams({
      product_code: this.cfg.esewa.productCode,
      total_amount: toRupees(amountPaisa),
      transaction_uuid: txnId,
    });
    const res = await fetchWithTimeout(
      `${this.cfg.esewa.statusUrl}?${query}`,
      { method: 'GET' },
      this.cfg.timeoutMs,
    );
    if (!res.ok) {
      throw new GatewayError(`eSewa status check returned ${res.status}`);
    }
    const body = (await res.json()) as {
      status?: string;
      ref_id?: string | null;
      total_amount?: number | string;
    };

    switch (body.status) {
      case 'COMPLETE':
        return {
          status: 'paid',
          reference: body.ref_id ?? txnId,
          amountPaisa: Math.round(Number(body.total_amount) * 100),
        };
      case 'PENDING':
      case 'AMBIGUOUS':
        return { status: 'pending' };
      default:
        // NOT_FOUND (never paid), CANCELED, FULL_REFUND, PARTIAL_REFUND
        return { status: 'failed', reason: `eSewa status ${body.status}` };
    }
  }

  private sign(message: string): string {
    return createHmac('sha256', this.cfg.esewa.secretKey)
      .update(message)
      .digest('base64');
  }
}

/** 1050 paisa -> "10.5". eSewa amounts are rupees. */
function toRupees(paisa: number): string {
  return String(paisa / 100);
}
