import type { AuthResponse, AuthUser } from '../types';
import { request } from './client';

export function login(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

/** Creates the account only; log in afterwards to get a session. */
export function register(
  name: string,
  email: string,
  password: string,
): Promise<AuthUser> {
  return request<AuthUser>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

/** Revokes this device's refresh token; the server also clears the cookie. */
export function logout(): Promise<void> {
  return request<void>('/auth/logout', { method: 'POST' });
}
