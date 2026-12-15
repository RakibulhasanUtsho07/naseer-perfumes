"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";

export type AdminIdentity = {
  id: string;
  username: string;
  email: string;
  role: "owner" | "manager";
};

type ApiOptions = Omit<RequestInit, "body"> & { body?: unknown; contentType?: string };
type AuthContextValue = {
  admin: AdminIdentity | null;
  status: "loading" | "authenticated" | "unauthenticated";
  apiConfigured: boolean;
  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  request: <T>(path: string, options?: ApiOptions) => Promise<T>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") ?? "";

type ApiEnvelope<T> = { data?: T; error?: { message?: string }; message?: string };

function responseMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object") {
    const value = payload as ApiEnvelope<unknown>;
    return value.error?.message ?? value.message ?? fallback;
  }
  return fallback;
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminIdentity | null>(null);
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const accessToken = useRef<string | null>(null);
  const refreshInFlight = useRef<Promise<boolean> | null>(null);

  const refresh = useCallback(async (): Promise<boolean> => {
    if (!API_BASE) {
      accessToken.current = null;
      setAdmin(null);
      setStatus("unauthenticated");
      return false;
    }
    if (refreshInFlight.current) return refreshInFlight.current;
    const task = (async () => {
      try {
        const response = await fetch(API_BASE + "/api/v1/admin/auth/refresh", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: { "x-admin-refresh-request": "1", Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Admin session expired.");
        const payload = await response.json() as ApiEnvelope<{
          accessToken: string; admin: AdminIdentity;
        }>;
        if (!payload.data?.accessToken || !payload.data.admin) throw new Error("Invalid refresh response.");
        accessToken.current = payload.data.accessToken;
        setAdmin(payload.data.admin);
        setStatus("authenticated");
        return true;
      } catch {
        accessToken.current = null;
        setAdmin(null);
        setStatus("unauthenticated");
        return false;
      }
    })();
    refreshInFlight.current = task;
    try { return await task; }
    finally { refreshInFlight.current = null; }
  }, []);

  useEffect(() => { void Promise.resolve().then(() => refresh()); }, [refresh]);

  const signIn = useCallback(async (identifier: string, password: string) => {
    if (!API_BASE) throw new Error("Admin API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL first.");
    const response = await fetch(API_BASE + "/api/v1/admin/auth/login", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ identifier, password }),
    });
    const payload = await response.json().catch(() => null) as ApiEnvelope<{
      accessToken: string; admin: AdminIdentity;
    }> | null;
    if (!response.ok || !payload?.data?.accessToken || !payload.data.admin) {
      throw new Error(responseMessage(payload, "Unable to sign in. Check your credentials and API configuration."));
    }
    accessToken.current = payload.data.accessToken;
    setAdmin(payload.data.admin);
    setStatus("authenticated");
  }, []);

  const signOut = useCallback(async () => {
    if (API_BASE && accessToken.current) {
      try {
        await fetch(API_BASE + "/api/v1/admin/auth/logout", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: { Authorization: "Bearer " + accessToken.current },
        });
      } catch { /* Local logout still clears the in-memory session. */ }
    }
    accessToken.current = null;
    setAdmin(null);
    setStatus("unauthenticated");
  }, []);

  const request = useCallback(async <T,>(path: string, options: ApiOptions = {}): Promise<T> => {
    if (!API_BASE) throw new Error("Admin API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL first.");
    const execute = async () => {
      const { body: requestBody, contentType, ...requestOptions } = options;
      const headers = new Headers(requestOptions.headers);
      headers.set("Accept", "application/json");
      let body: BodyInit | undefined;
      if (requestBody !== undefined) {
        if (typeof Blob !== "undefined" && requestBody instanceof Blob) {
          body = requestBody;
          headers.set("Content-Type", contentType || requestBody.type || "application/octet-stream");
        } else if (typeof FormData !== "undefined" && requestBody instanceof FormData) {
          body = requestBody;
          if (contentType) headers.set("Content-Type", contentType);
        } else if (typeof requestBody === "string") {
          body = requestBody;
          if (contentType) headers.set("Content-Type", contentType);
        } else {
          body = JSON.stringify(requestBody);
          headers.set("Content-Type", contentType || "application/json");
        }
      }
      if (accessToken.current) headers.set("Authorization", "Bearer " + accessToken.current);
      const response = await fetch(API_BASE + "/api/v1" + path, {
        ...requestOptions,
        headers,
        credentials: "include",
        cache: "no-store",
        body,
      });
      const payload = response.status === 204 ? null : await response.json().catch(() => null) as ApiEnvelope<T> | null;
      return { response, payload };
    };

    let result = await execute();
    if (result.response.status === 401 && await refresh()) result = await execute();
    if (!result.response.ok) {
      if (result.response.status === 401) {
        accessToken.current = null;
        setAdmin(null);
        setStatus("unauthenticated");
      }
      throw new Error(responseMessage(result.payload, "Request failed (" + result.response.status + ")."));
    }
    if (result.response.status === 204) return undefined as T;
    if (!result.payload || result.payload.data === undefined) {
      throw new Error("The API returned an unexpected response.");
    }
    return result.payload.data;
  }, [refresh]);

  const value = useMemo(() => ({
    admin, status, apiConfigured: Boolean(API_BASE), signIn, signOut, request,
  }), [admin, status, signIn, signOut, request]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAdminAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAdminAuth must be used inside AdminAuthProvider.");
  return context;
}
