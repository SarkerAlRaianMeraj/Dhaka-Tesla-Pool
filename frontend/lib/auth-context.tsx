"use client";

import { usePathname, useRouter } from "next/navigation";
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

/** How long the on-load session check may take before the API counts as down. */
const SESSION_CHECK_TIMEOUT_MS = 10_000;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isServerUnavailable, setIsServerUnavailable] = useState(false);
  // Bumped by "Retry" to run the session check again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchSession = async (): Promise<void> => {
      try {
        // Bounded: a free-tier API that is asleep or crash-looping can hold the
        // proxied request open indefinitely, and an unbounded wait here was an
        // endless "Loading…" spinner.
        const response = await apiClient.get<SessionUser>("/auth/me", {
          timeout: SESSION_CHECK_TIMEOUT_MS,
        });
        if (!cancelled) {
          setUser(response.data);
          setIsServerUnavailable(false);
        }
      } catch (error) {
        if (cancelled) return;
        if (isUnauthorized(error)) {
          // 401 simply means signed out, the normal case on a first visit.
          setUser(null);
          setIsServerUnavailable(false);
        } else {
          // Timeout, network failure, 5xx: the API is not answering. Showing the
          // signed-out UI here would send people to a login form that cannot work.
          console.error(getErrorMessage(error, "Session check failed"));
          setUser(null);
          setIsServerUnavailable(true);
        }
      } finally {
        // Always settles, success or failure, so the loading state cannot stick.
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchSession();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retrySession = useCallback(() => {
    setIsServerUnavailable(false);
    setIsLoading(true);
    setAttempt((n) => n + 1);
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

  return (
    <AuthContext.Provider value={value}>
      {/* The landing never reads the session, so an outage must not cover it. */}
      {isServerUnavailable && pathname !== "/" ? (
        <ServerUnavailable onRetry={retrySession} />
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

/**
 * Shown in place of the page when the session check times out or the API
 * answers 5xx. Rendering it instead of `children` also keeps the protected
 * pages' "no user, go to /login" redirects from firing on an outage.
 */
const ServerUnavailable = ({ onRetry }: { onRetry: () => void }) => (
  <main
    role="alert"
    className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center"
  >
    <p className="text-lg font-semibold">The server is starting up, please try again.</p>
    <p className="max-w-md text-sm text-base-content/60">
      The API did not answer in time. On the free hosting tier it can take about a
      minute to wake up.
    </p>
    <button type="button" className="btn btn-primary" onClick={onRetry}>
      Retry
    </button>
  </main>
);

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
};