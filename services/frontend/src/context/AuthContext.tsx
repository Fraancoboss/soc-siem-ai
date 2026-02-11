import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren
} from "react";

import { getMe, login, register } from "../services/auth";
import type { AuthCredentials, AuthUser } from "../types/api";

const AUTH_TOKEN_KEY = "soc_siem_ai_jwt";

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  loginWithEmail: (credentials: AuthCredentials) => Promise<void>;
  registerWithEmail: (credentials: AuthCredentials) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const activeToken = token ?? localStorage.getItem(AUTH_TOKEN_KEY);
    if (!activeToken) {
      setUser(null);
      setToken(null);
      return;
    }

    try {
      const profile = await getMe(activeToken);
      setToken(activeToken);
      setUser(profile);
    } catch {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      setToken(null);
      setUser(null);
    }
  }, [token]);

  useEffect(() => {
    const bootstrap = async () => {
      const stored = localStorage.getItem(AUTH_TOKEN_KEY);
      if (!stored) {
        setLoading(false);
        return;
      }

      await refreshUser();
      setLoading(false);
    };

    void bootstrap();
  }, [refreshUser]);

  const applyAuth = useCallback((newToken: string, newUser: AuthUser) => {
    localStorage.setItem(AUTH_TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const loginWithEmail = useCallback(
    async (credentials: AuthCredentials) => {
      const response = await login(credentials);
      applyAuth(response.access_token, response.user);
    },
    [applyAuth]
  );

  const registerWithEmail = useCallback(
    async (credentials: AuthCredentials) => {
      const response = await register(credentials);
      applyAuth(response.access_token, response.user);
    },
    [applyAuth]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      loading,
      loginWithEmail,
      registerWithEmail,
      refreshUser,
      logout
    }),
    [user, token, loading, loginWithEmail, registerWithEmail, refreshUser, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
