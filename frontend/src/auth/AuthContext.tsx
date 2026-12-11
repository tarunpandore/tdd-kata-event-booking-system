import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { configureApiAuth } from '../api/client';
import { authApi } from '../api/endpoints';
import type { User } from '../types/api';

interface AuthContextValue {
  user: User | null;
  isRestoring: boolean;
  restoreFailed: boolean;
  sessionExpiredNotice: boolean;
  clearSessionExpiredNotice: () => void;
  retryRestore: () => void;
  setSession: (user: User, csrfToken: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const csrfTokenRef = useRef<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);

  const setSession = useCallback((nextUser: User, nextCsrf: string) => {
    csrfTokenRef.current = nextCsrf;
    setUser(nextUser);
    setSessionExpiredNotice(false);
  }, []);

  const clearLocalSession = useCallback((expired = false) => {
    csrfTokenRef.current = null;
    setUser(null);
    if (expired) {
      setSessionExpiredNotice(true);
    }
  }, []);

  useEffect(() => {
    configureApiAuth({
      getCsrfToken: () => csrfTokenRef.current,
      onUnauthorized: () => clearLocalSession(true),
    });
  }, [clearLocalSession]);

  const runRestore = useCallback(async () => {
    try {
      const session = await authApi.me();
      csrfTokenRef.current = session.csrfToken;
      setUser(session.user);
      setRestoreFailed(false);
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        (err as { status?: number }).status === 401
      ) {
        clearLocalSession(false);
        setRestoreFailed(false);
      } else {
        setRestoreFailed(true);
      }
    } finally {
      setIsRestoring(false);
    }
  }, [clearLocalSession]);

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((session) => {
        if (!active) return;
        csrfTokenRef.current = session.csrfToken;
        setUser(session.user);
        setRestoreFailed(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (
          typeof err === 'object' &&
          err !== null &&
          'status' in err &&
          (err as { status?: number }).status === 401
        ) {
          clearLocalSession(false);
          setRestoreFailed(false);
        } else {
          setRestoreFailed(true);
        }
      })
      .finally(() => {
        if (active) setIsRestoring(false);
      });
    return () => {
      active = false;
    };
  }, [clearLocalSession]);

  const retryRestore = useCallback(() => {
    setIsRestoring(true);
    setRestoreFailed(false);
    void runRestore();
  }, [runRestore]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local state regardless of logout network/CSRF error (DESIGN §8).
    } finally {
      clearLocalSession(false);
    }
  }, [clearLocalSession]);

  const clearSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isRestoring,
      restoreFailed,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      retryRestore,
      setSession,
      logout,
    }),
    [
      user,
      isRestoring,
      restoreFailed,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      retryRestore,
      setSession,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
