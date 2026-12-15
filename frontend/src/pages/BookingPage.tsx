import { useEffect, useState } from 'react';
import { BookingResult } from '../components/BookingResult';
import { BookingSummary } from '../components/BookingSummary';
import { MyBookingsList } from '../components/MyBookingsList';
import { TierList } from '../components/TierList';
import { useCreateBooking } from '../hooks/useCreateBooking';
import { useMyBookings } from '../hooks/useMyBookings';
import { useTiers } from '../hooks/useTiers';
import { useHashRoute } from '../hooks/useHashRoute';
import type { PaymentMethod } from '../types';
import { EVENT_NAME, EVENT_TAGLINE } from '../constants';

export function BookingPage() {
  const { tiers, loading, error: loadError, reload } = useTiers();
  const mine = useMyBookings();
  const { booking, error, submitting, submit, resume, reset, setError } =
    useCreateBooking();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // eSewa / Khalti send the user back to #/payment/<id> (or #/payment/error).
  const route = useHashRoute();
  const returnedId = /^#\/payment\/(\d+)$/.exec(route)?.[1];
  const returnedWithError = route === '#/payment/error';
  useEffect(() => {
    if (returnedId) void resume(Number(returnedId));
  }, [returnedId, resume]);
  useEffect(() => {
    if (returnedWithError) {
      setError('We could not verify that payment. Check My bookings below.');
    }
  }, [returnedWithError, setError]);

  // When a booking settles (confirmed, failed or expired, including a pending
  // one that settles later through polling), stock and the user's list have
  // changed: refresh both.
  const showLatestBookings = mine.showLatest;
  const finalStatus =
    booking && booking.status !== 'pending' ? booking.status : null;
  useEffect(() => {
    if (!finalStatus) return;
    void reload();
    showLatestBookings(); // the new booking is on page 1
  }, [finalStatus, reload, showLatestBookings]);

  const selected = tiers.find((t) => t.id === selectedId) ?? null;

  async function handleBook(quantity: number, paymentMethod: PaymentMethod) {
    if (!selected) return;
    await submit({ tierId: selected.id, quantity, paymentMethod });
    // Refreshing happens in the effect above once the booking settles.
  }

  function handleDone() {
    reset();
    window.location.hash = '#/';
    setSelectedId(null);
    // Others may have booked while the result was on screen.
    void reload();
  }

  return (
    <main className="page">
      <header className="hero">
        <h1>{EVENT_NAME}</h1>
        <p>{EVENT_TAGLINE}</p>
      </header>

      {!booking && <h2 className="section-title">Choose your tickets</h2>}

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

      <section className="my-bookings">
        <h2 className="section-title">My bookings</h2>
        <MyBookingsList
          bookings={mine.bookings}
          tiers={tiers}
          loading={mine.loading}
          error={mine.error}
          onRetry={mine.reload}
          page={mine.page}
          totalPages={mine.totalPages}
          total={mine.total}
          pageSize={mine.pageSize}
          onPageChange={mine.setPage}
        />
      </section>
    </main>
  );
}
