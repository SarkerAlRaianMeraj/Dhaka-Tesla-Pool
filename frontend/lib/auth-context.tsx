"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiClient, getErrorMessage, isUnauthorized } from "./apiClient";
import type {
  ChangePasswordData,
  LoginData,
  ProfileData,
  RegisterData,
} from "./schemas";
import type { LoginResponse, RegisterResponse, SessionUser, Wallet } from "./types";

/**
 * Client-side session state.
 *
 * There is deliberately nothing stored in `localStorage`: the JWT is an httpOnly
 * cookie that JavaScript cannot read (D15), so "am I signed in?" is answered by
 * asking the API. That costs one `GET /auth/me` on load and buys the fact that
 * no token is ever reachable by injected script.
 *
 * `isLoading` is true on the server render and on the first client render alike,
 * so the markup matches during hydration and no signed-out flash appears.
 */
type AuthContextValue = {
  user: SessionUser | null;
  isLoading: boolean;
  login: (data: LoginData) => Promise<SessionUser>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  /** Re-reads the session from the API, so a saved profile shows up everywhere. */
  refresh: () => Promise<void>;
  updateProfile: (data: ProfileData) => Promise<SessionUser>;
  changePassword: (data: ChangePasswordData) => Promise<void>;
  /** Adds to the passenger's simulated TeslaPay balance (FR-F3). */
  topUp: (amountPoysha: number) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const fetchSession = async (): Promise<void> => {
      try {
        const response = await apiClient.get<SessionUser>("/auth/me");
        if (!cancelled) setUser(response.data);
      } catch (error) {
        // 401 simply means signed out, which is the normal case on a first visit.
        // A network failure is also tolerated: the user simply appears signed out
        // and the next request surfaces the real problem.
        if (!cancelled && !isUnauthorized(error)) {
          console.error(getErrorMessage(error, "Session check failed"));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (data: LoginData): Promise<SessionUser> => {
    const response = await apiClient.post<LoginResponse>("/auth/login", data);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const register = useCallback(async (data: RegisterData): Promise<void> => {
    await apiClient.post<RegisterResponse>("/auth/register", data);
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiClient.post("/auth/logout");
    } finally {
      // The local state is cleared even if the request fails: the user asked to
      // leave, and the cookie expires on its own regardless.
      setUser(null);
      router.push("/");
    }
  }, [router]);

  const refresh = useCallback(async (): Promise<void> => {
    const response = await apiClient.get<SessionUser>("/auth/me");
    setUser(response.data);
  }, []);

  /**
   * Saves the profile and adopts the server's answer as the session.
   *
   * The response is the updated user (`POST /auth/profile` re-issues the cookie and
   * returns the fresh view), so setting it here updates the rail, the profile form
   * and the navbar in one step rather than trusting the form's own state and
   * re-reading separately.
   *
   * A blank mobile or address is sent as `null`, not `""`: the API stores `null` for
   * "not set" and a form cannot otherwise clear a value that already exists.
   */
  const updateProfile = useCallback(
    async (data: ProfileData): Promise<SessionUser> => {
      const response = await apiClient.post<SessionUser>("/auth/profile", {
        name: data.name,
        email: data.email,
        mobileNumber: data.mobileNumber.trim() === "" ? null : data.mobileNumber.trim(),
        address: data.address.trim() === "" ? null : data.address.trim(),
      });
      setUser(response.data);
      return response.data;
    },
    [],
  );

  const changePassword = useCallback(
    async (data: ChangePasswordData): Promise<void> => {
      // `confirmPassword` is a form-only guard; the API never sees it.
      await apiClient.post("/auth/password", {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
    },
    [],
  );

  /**
   * Funds the wallet, then re-reads the session (FR-F3, screen P5).
   *
   * The API answers with the new balance, but `refresh` is used rather than that
   * one number: the balance lives in the session cookie's user, and re-reading it
   * is what keeps the topbar, the profile card and any fare check from disagreeing
   * about how much the passenger has.
   */
  const topUp = useCallback(
    async (amountPoysha: number): Promise<void> => {
      await apiClient.post<Wallet>("/wallet/top-up", { amountPoysha });
      await refresh();
    },
    [refresh],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      login,
      register,
      logout,
      refresh,
      updateProfile,
      changePassword,
      topUp,
    }),
    [
      user,
      isLoading,
      login,
      register,
      logout,
      refresh,
      updateProfile,
      changePassword,
      topUp,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
};