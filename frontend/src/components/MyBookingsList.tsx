import type { Booking, Tier } from "../types";
import { formatPrice } from "../utils/formatPrice";
import { Pagination } from "./Pagination";

// e.g. "13 Dec 2026, 18:14", in the viewer's own time zone.
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

interface Props {
  bookings: Booking[];
  tiers: Tier[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function MyBookingsList({
  bookings,
  tiers,
  loading,
  error,
  onRetry,
  page,
  totalPages,
  total,
  pageSize,
  onPageChange,
}: Props) {
  const tierName = (id: number) =>
    tiers.find((t) => t.id === id)?.name ?? `Tier #${id}`;

  if (error) {
    return (
      <div className="alert">
        {error}{" "}
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  if (loading && bookings.length === 0) {
    return <p className="muted">Loading your bookings…</p>;
  }
  if (bookings.length === 0) {
    return <p className="muted">You have no bookings yet.</p>;
  }

  return (
    <>
      <div className="table-wrap">
        <table className="admin-table bookings-table">
          <thead>
            <tr>
              <th>S.N.</th>
              <th>Tier</th>
              <th className="num">Tickets</th>
              <th className="num">Total</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b, i) => (
              <tr key={b.id}>
                {/* Serial number continues across pages: page 2 starts at 11. */}
                <td className="muted">{(page - 1) * pageSize + i + 1}</td>
                <td>{tierName(b.tierId)}</td>
                <td className="num">{b.quantity}</td>
                <td className="num">{formatPrice(b.amountCents)}</td>
                <td>
                  <span className={`status status-${b.status}`}>
                    {b.status}
                  </span>
                </td>
                <td className="muted">
                  {b.paymentMethod === "esewa" ? "eSewa" : "Khalti"}
                  {b.paymentReference && ` · ${b.paymentReference}`}
                </td>
                <td className="muted">
                  {dateFormat.format(new Date(b.createdAt))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        totalPages={totalPages}
        total={total}
        pageSize={pageSize}
        disabled={loading}
        onChange={onPageChange}
      />
    </>
  );
}
