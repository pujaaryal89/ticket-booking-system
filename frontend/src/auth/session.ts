import type { AuthResponse, AuthUser } from '../types';

// The session lives in localStorage so a refresh keeps you logged in.
// Trade-off: readable by any script on the page (XSS). An httpOnly cookie
// would avoid that but needs CSRF handling; fine for this exercise.
const KEY = 'ticket-booking.session';

export interface Session {
  token: string;
  /** Epoch milliseconds when the token stops being valid. */
  expiresAt: number;
  user: AuthUser;
}

export function toSession(res: AuthResponse): Session {
  return {
    token: res.accessToken,
    expiresAt: Date.now() + res.expiresIn * 1000,
    user: res.user,
  };
}

export function saveSession(session: Session): void {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(KEY);
}

/** Returns the stored session, or null if missing, corrupt or expired. */
export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    if (!session.token || session.expiresAt <= Date.now()) {
      clearSession();
      return null;
    }
    return session;
  } catch {
    clearSession();
    return null;
  }
}
