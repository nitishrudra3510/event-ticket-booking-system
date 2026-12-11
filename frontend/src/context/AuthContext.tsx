import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { login as loginRequest } from "../services/auth.service";
import {
  authExpiredEvent,
  clearSession,
  readSession,
  writeSession
} from "../services/session-storage";
import type { SafeUser } from "../types/api";

interface AuthContextValue {
  user: SafeUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession);

  const logout = useCallback(() => {
    clearSession();
    setSession(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await loginRequest({ email, password });
    const nextSession = {
      user: result.user,
      accessToken: result.accessToken
    };
    writeSession(nextSession);
    setSession(nextSession);
  }, []);

  useEffect(() => {
    window.addEventListener(authExpiredEvent, logout);
    return () => window.removeEventListener(authExpiredEvent, logout);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      login,
      logout
    }),
    [session, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
