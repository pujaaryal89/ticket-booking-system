import type { Booking } from '../types';
import { formatPrice } from '../utils/formatPrice';

interface Props {
  booking: Booking;
  tierName: string;
  onDone: () => void;
}

export function BookingResult({ booking, tierName, onDone }: Props) {
  const ok = booking.status === 'confirmed';
  const pending = booking.status === 'pending';
  const expired = booking.status === 'expired';

  if (pending) {
    return (
      <div className="result pending" role="status">
        <h2>Processing your payment…</h2>
        <p>
          {booking.quantity} × {tierName} · {formatPrice(booking.amountCents)}
        </p>
        <p className="muted">
          Booking #{booking.id}. This page updates automatically.
        </p>
      </div>
    );
  }

  return (
    <div className={`result ${ok ? 'success' : 'failure'}`} role="status">
      <h2>
        {ok ? 'Booking confirmed' : expired ? 'Booking expired' : 'Payment failed'}
      </h2>
      <p>
        {booking.quantity} × {tierName} · {formatPrice(booking.amountCents)}
      </p>
      {ok ? (
        <p className="muted">
          Booking #{booking.id}
          {booking.paymentReference && ` · Ref ${booking.paymentReference}`}
        </p>
      ) : (
        <p className="muted">
          {expired
            ? 'The booking was not completed in time and the tickets were released.'
            : 'No charge was made and the tickets were released.'}
        </p>
      )}
      <button type="button" onClick={onDone}>
        {ok ? 'Book more' : 'Try again'}
      </button>
    </div>
  );
}
