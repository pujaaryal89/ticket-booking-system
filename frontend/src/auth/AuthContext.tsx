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
import { refreshSession, setUnauthorizedHandler } from '../api/client';
import type { AuthResponse, AuthUser } from '../types';
import { clearSession, setAccessToken } from './session';

interface AuthState {
  user: AuthUser | null;
  /** False until we know whether the refresh cookie still holds a session. */
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Creates the account; does not log in. */
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  const start = useCallback((res: AuthResponse) => {
    setAccessToken(res.accessToken);
    setUser(res.user);
  }, []);

  // On page load the access token (memory) is gone. If the refresh cookie is
  // still valid, this logs the user back in without a password.
  useEffect(() => {
    let active = true;
    void refreshSession().then((res) => {
      if (!active) return;
      if (res) setUser(res.user);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // The client calls this when a refresh fails: the session is over.
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const logout = useCallback(() => {
    // Log out locally first; a network error must not keep you logged in.
    clearSession();
    setUser(null);
    void authApi.logout().catch(() => {});
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      logout,
      login: async (email, password) =>
        start(await authApi.login(email, password)),
      register: async (name, email, password) => {
        await authApi.register(name, email, password);
      },
    }),
    [user, ready, logout, start],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
