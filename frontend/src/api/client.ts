import { clearSession, getAccessToken, setAccessToken } from '../auth/session';
import type { AuthResponse } from '../types';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

/** Error carrying the HTTP status and the backend's `message`. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Called when the session is over (refresh failed) so the UI can return to
// the login screen.
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

let refreshing: Promise<AuthResponse | null> | null = null;

/**
 * Swaps the refresh cookie for a new access token.
 * Single-flight: callers that arrive while a refresh is running share it.
 * Sending the same refresh token twice would look like theft to the server
 * (React StrictMode runs effects twice, and many requests can 401 at once).
 */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const body = (await res.json()) as AuthResponse;
    setAccessToken(body.accessToken);
    return body;
  })()
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

function send(path: string, init: RequestInit): Promise<Response> {
  const token = getAccessToken();
  return fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include', // the refresh cookie (only sent to /auth/*)
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...init.headers,
    },
  });
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let res = await send(path, init);

  // Access token expired (or missing after a reload): refresh once, retry.
  // Not for /auth/*: a 401 from login means a wrong password.
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession();
    if (refreshed) res = await send(path, init);
    if (!refreshed || res.status === 401) {
      clearSession();
      onUnauthorized?.();
    }
  }

  if (!res.ok) {
    // The backend's exception filter returns { statusCode, message, ... };
    // message can be a string or a list of validation errors.
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message)
      ? body.message.join(', ')
      : (body?.message ?? `Request failed (${res.status})`);
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
