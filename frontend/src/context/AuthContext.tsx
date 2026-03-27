import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import api, { setAuthToken } from "../lib/api";
import type { AuthResponse, Role, User } from "../lib/types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { name: string; email: string; password: string; role: Role }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const TOKEN_STORAGE_KEY = "smartattend-token";

function applyAuth(response: AuthResponse, setUser: (value: User | null) => void, setTokenState: (value: string | null) => void) {
  localStorage.setItem(TOKEN_STORAGE_KEY, response.access_token);
  setAuthToken(response.access_token);
  setTokenState(response.access_token);
  setUser(response.user);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!savedToken) {
      setIsLoading(false);
      return;
    }

    setAuthToken(savedToken);
    setTokenState(savedToken);
    api
      .get<User>("/auth/me")
      .then((response) => setUser(response.data))
      .catch(() => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setAuthToken(null);
        setTokenState(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const response = await api.post<AuthResponse>("/auth/login", { email, password });
    applyAuth(response.data, setUser, setTokenState);
  }

  async function register(payload: { name: string; email: string; password: string; role: Role }) {
    const response = await api.post<AuthResponse>("/auth/register", payload);
    applyAuth(response.data, setUser, setTokenState);
  }

  function logout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setAuthToken(null);
    setTokenState(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
