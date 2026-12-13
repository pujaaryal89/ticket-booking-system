import { clearSession, loadSession } from '../auth/session';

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

// Called when the server rejects our token (expired or invalid) so the UI can
// return to the login screen.
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const session = loadSession();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(session && { Authorization: `Bearer ${session.token}` }),
      ...init.headers,
    },
  });

  if (!res.ok) {
    // A 401 while we held a token means it is no longer valid. (A 401 from the
    // login form has no session and is just a "wrong password" message.)
    if (res.status === 401 && session) {
      clearSession();
      onUnauthorized?.();
    }
    // The backend's exception filter returns { statusCode, message, ... };
    // message can be a string or a list of validation errors.
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message)
      ? body.message.join(', ')
      : (body?.message ?? `Request failed (${res.status})`);
    throw new ApiError(res.status, message);
  }

  return res.json() as Promise<T>;
}
