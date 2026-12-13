export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// Users are mocked (no auth). Every request acts as this seeded demo user.
export const DEMO_USER_ID = import.meta.env.VITE_DEMO_USER_ID ?? '1';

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

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-User-Id': DEMO_USER_ID,
      ...init.headers,
    },
  });

  if (!res.ok) {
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
