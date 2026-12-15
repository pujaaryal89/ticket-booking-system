import { useState } from 'react';
import type { PaymentMethod, Tier } from '../types';
import { formatPrice } from '../utils/formatPrice';

// Mirrors MAX_TICKETS_PER_BOOKING in the backend's CreateBookingDto.
const MAX_PER_BOOKING = 10;

interface Props {
  tier: Tier;
  submitting: boolean;
  onBook: (quantity: number, paymentMethod: PaymentMethod) => void;
}

export function BookingSummary({ tier, submitting, onBook }: Props) {
  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('esewa');

  const max = Math.min(MAX_PER_BOOKING, tier.available);
  const qty = Math.min(quantity, max); // stock may drop after a reload

  return (
    <form
      className="card summary"
      onSubmit={(e) => {
        e.preventDefault();
        onBook(qty, paymentMethod);
      }}
    >
      <h2>{tier.name}</h2>

      <label>
        Quantity
        <select
          value={qty}
          onChange={(e) => setQuantity(Number(e.target.value))}
        >
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend>Pay with (sandbox)</legend>
        {(['esewa', 'khalti'] as const).map((m) => (
          <label key={m} className="radio">
            <input
              type="radio"
              name="payment"
              value={m}
              checked={paymentMethod === m}
              onChange={() => setPaymentMethod(m)}
            />
            {m === 'esewa' ? 'eSewa' : 'Khalti'}
          </label>
        ))}
      </fieldset>

      <p className="muted small">
        You will be sent to {paymentMethod === 'esewa' ? 'eSewa' : 'Khalti'}{' '}
        to pay, then brought back here.
      </p>

      <p className="total">
        Total <strong>{formatPrice(tier.priceCents * qty)}</strong>
      </p>

      <button type="submit" className="primary" disabled={submitting}>
        {submitting ? 'Redirecting…' : 'Book and pay'}
      </button>
    </form>
  );
}
