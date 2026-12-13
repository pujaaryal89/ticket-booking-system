import type { Booking } from '../types';
import { formatPrice } from '../utils/formatPrice';

interface Props {
  booking: Booking;
  tierName: string;
  onDone: () => void;
}

export function BookingResult({ booking, tierName, onDone }: Props) {
  const ok = booking.status === 'confirmed';

  return (
    <div className={`result ${ok ? 'success' : 'failure'}`} role="status">
      <h2>{ok ? 'Booking confirmed' : 'Payment failed'}</h2>
      <p>
        {booking.quantity} × {tierName} · {formatPrice(booking.amountCents)}
      </p>
      {ok ? (
        <p className="muted">
          Booking #{booking.id}
          {booking.paymentReference && ` · Ref ${booking.paymentReference}`}
        </p>
      ) : (
        <p className="muted">No charge was made and the tickets were released.</p>
      )}
      <button type="button" onClick={onDone}>
        {ok ? 'Book more' : 'Try again'}
      </button>
    </div>
  );
}
