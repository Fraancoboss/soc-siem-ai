import type { AuthCredentials, AuthResponse, AuthUser } from "../types/api";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

async function authRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(options?.headers || {})
    },
    ...options
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // keep default detail
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export function register(credentials: AuthCredentials) {
  return authRequest<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(credentials)
  });
}

export function login(credentials: AuthCredentials) {
  return authRequest<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials)
  });
}

export function getMe(token: string) {
  return authRequest<AuthUser>("/auth/me", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
}
