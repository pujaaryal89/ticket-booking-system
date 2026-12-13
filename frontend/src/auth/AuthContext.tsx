import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as authApi from '../api/auth.api';
import { setUnauthorizedHandler } from '../api/client';
import type { AuthResponse, AuthUser } from '../types';
import { clearSession, loadSession, saveSession, toSession } from './session';

interface AuthState {
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(
    () => loadSession()?.user ?? null,
  );

  const start = useCallback((res: AuthResponse) => {
    saveSession(toSession(res));
    setUser(res.user);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  // Back to the login screen when the API says our token is no longer valid.
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  // Log out automatically at the moment the token expires.
  useEffect(() => {
    if (!user) return;
    const session = loadSession();
    if (!session) return;
    const timer = setTimeout(logout, session.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [user, logout]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      logout,
      login: async (email, password) => start(await authApi.login(email, password)),
      register: async (name, email, password) =>
        start(await authApi.register(name, email, password)),
    }),
    [user, logout, start],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
