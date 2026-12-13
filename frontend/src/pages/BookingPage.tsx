import { useState } from 'react';
import { BookingResult } from '../components/BookingResult';
import { BookingSummary } from '../components/BookingSummary';
import { TierList } from '../components/TierList';
import { useCreateBooking } from '../hooks/useCreateBooking';
import { useTiers } from '../hooks/useTiers';
import type { PaymentMethod } from '../types';

export function BookingPage() {
  const { tiers, loading, error: loadError, reload } = useTiers();
  const { booking, error, submitting, submit, reset } = useCreateBooking();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const selected = tiers.find((t) => t.id === selectedId) ?? null;

  async function handleBook(quantity: number, paymentMethod: PaymentMethod) {
    if (!selected) return;
    await submit({ tierId: selected.id, quantity, paymentMethod });
    // Stock changed (ours or someone else's booking): refresh availability.
    void reload();
  }

  function handleDone() {
    reset();
    setSelectedId(null);
  }

  return (
    <main className="page">
      <header>
        <h1>Concert Tickets</h1>
        <p className="muted">All prices in USD</p>
      </header>

      {loading && tiers.length === 0 && <p className="muted">Loading tickets…</p>}

      {loadError && (
        <div className="alert">
          {loadError}{' '}
          <button type="button" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      )}

      {booking ? (
        <BookingResult
          booking={booking}
          tierName={
            tiers.find((t) => t.id === booking.tierId)?.name ?? 'tickets'
          }
          onDone={handleDone}
        />
      ) : (
        <>
          <TierList
            tiers={tiers}
            selectedId={selectedId}
            onSelect={(t) => setSelectedId(t.id)}
          />

          {error && <div className="alert">{error}</div>}

          {selected && selected.available > 0 && (
            <BookingSummary
              key={selected.id}
              tier={selected}
              submitting={submitting}
              onBook={handleBook}
            />
          )}
        </>
      )}
    </main>
  );
}
