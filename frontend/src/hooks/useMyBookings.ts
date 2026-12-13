import { useCallback, useEffect, useState } from "react";
import { fetchMyBookings } from "../api/bookings.api";
import type { Booking } from "../types";

export const BOOKINGS_PAGE_SIZE = 10;

export function useMyBookings() {
  const [page, setPage] = useState(1);
  // Bumped to refetch even when the page number does not change.
  const [version, setVersion] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Ignore a slow response for a page the user has already left.
    let stale = false;
    setLoading(true);
    setError(null);
    fetchMyBookings(page, BOOKINGS_PAGE_SIZE)
      .then((res) => {
        if (stale) return;
        setBookings(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .catch((err: unknown) => {
        if (!stale) {
          setError(
            err instanceof Error ? err.message : "Could not load bookings",
          );
        }
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [page, version]);

  /** Refetch the page on screen (e.g. after an error). */
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  /** Jump to page 1 and refetch: a new booking always lands there. */
  const showLatest = useCallback(() => {
    setPage(1);
    setVersion((v) => v + 1);
  }, []);

  return {
    bookings,
    page,
    total,
    totalPages,
    pageSize: BOOKINGS_PAGE_SIZE,
    loading,
    error,
    setPage,
    reload,
    showLatest,
  };
}
