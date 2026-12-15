/**
 * Common shape for redirect-based wallets (eSewa, Khalti).
 *
 * Flow: initiate() -> browser pays on the gateway's site -> gateway redirects
 * back to our callback -> verify() asks the gateway server-to-server.
 * The redirect itself is never trusted: only verify() decides.
 */

/** What the browser must do to reach the gateway's payment page. */
export type PaymentInstructions =
  | { type: 'redirect'; url: string }
  | { type: 'form'; url: string; fields: Record<string, string> };

export interface PaymentRequest {
  bookingId: number;
  amountPaisa: number;
  description: string;
}

export interface InitiatedPayment {
  /** Gateway-side id we look the payment up by (eSewa uuid / Khalti pidx). */
  txnId: string;
  /** Saved so a retry or a page reload can send the user back to pay. */
  paymentUrl: string | null;
}

export type VerifyResult =
  | { status: 'paid'; reference: string; amountPaisa: number }
  | { status: 'failed'; reason: string }
  /** Not finished at the gateway yet (user still on the payment page). */
  | { status: 'pending' };

export interface PaymentGateway {
  initiate(req: PaymentRequest): Promise<InitiatedPayment>;
  /** Rebuilds the browser instructions for a booking that is still pending. */
  instructions(
    txn: InitiatedPayment,
    amountPaisa: number,
  ): PaymentInstructions | null;
  verify(txnId: string, amountPaisa: number): Promise<VerifyResult>;
}

export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GatewayError';
  }
}

/** fetch with a timeout, so a slow gateway cannot hang a request forever. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new GatewayError(`Gateway request failed: ${(err as Error).message}`);
  }
}
