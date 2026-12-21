// Access token: kept in memory only, so XSS can use it while the page is
// open but can't take a long-lived credential away. The refresh token lives
// in an httpOnly cookie that the browser manages; JavaScript never sees it.
// After a page reload, AuthProvider swaps that cookie for a new access token.
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearSession(): void {
  accessToken = null;
  // Remove what the old localStorage-based version stored.
  localStorage.removeItem('ticket-booking.session');
}
