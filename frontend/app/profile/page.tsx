"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/dashboard/AppShell";
import { TeslaPayTopUp } from "@/components/dashboard/TeslaPayTopUp";
import { FormError, PrimaryButton, TextInput } from "@/components/form-controls";
import { Eyebrow, Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, getErrorMessage, isUnauthorized } from "@/lib/apiClient";
import { useAuth } from "@/lib/auth-context";
import { formatPoysha, formatSeats } from "@/lib/format";
import { changePasswordSchema, firstIssue, profileSchema } from "@/lib/schemas";
import type { DriverRating, MyTesla, SessionUser, Tesla } from "@/lib/types";

/** The identity fields the form edits, as strings (an unset value reads as ""). */
type ProfileDraft = {
  name: string;
  email: string;
  mobileNumber: string;
  address: string;
};

/** The session's values in the form's string form, for seeding the draft. */
const draftFromUser = (user: SessionUser): ProfileDraft => ({
  name: user.name,
  email: user.email,
  mobileNumber: user.mobileNumber ?? "",
  address: user.address ?? "",
});

/**
 * Your profile, for both roles.
 *
 * This is the one screen both a passenger and a driver own, which is why it lives
 * at a single `/profile` rather than under a role-specific prefix: who you are does
 * not change because you happen to be driving today. It edits the four things the
 * account actually holds (name, email, mobile, address) plus the password, and for a
 * driver it also summarises the Tesla and the rating, because those are the two facts
 * that make the driver's profile *theirs*.
 *
 * The identity fields are held as an explicit `draft` that starts as `null`: while it
 * is `null` the inputs show the session's current values, and the first keystroke
 * creates the draft. Saving nulls it again, so the fields fall back to the server's
 * canonical (trimmed) values. This is deliberately not an effect that copies the
 * session into state — deriving from the session until the user types is simpler and
 * avoids a render pass that exists only to re-seed.
 *
 * Mobile and address are optional and can be cleared: a blank field is sent as
 * `null`, which is the one value the API reads as "remove this" (see
 * `UpdateProfileDto`).
 */
const ProfilePage = () => {
  const router = useRouter();
  const { user, isLoading, updateProfile, changePassword } = useAuth();

  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [profileError, setProfileError] = useState<string | undefined>(
    undefined,
  );
  const [profileStatus, setProfileStatus] = useState<string | undefined>(
    undefined,
  );
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordError, setPasswordError] = useState<string | undefined>(
    undefined,
  );
  const [passwordStatus, setPasswordStatus] = useState<string | undefined>(
    undefined,
  );
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // The driver's Tesla and rating, read only for a driver. Kept apart from the
  // identity form so a failure to load them cannot take the profile screen down.
  const [tesla, setTesla] = useState<Tesla | null>(null);
  const [rating, setRating] = useState<DriverRating | null>(null);
  const [isLoadingDriver, setIsLoadingDriver] = useState(false);
  const [driverError, setDriverError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (isLoading || !user || user.role !== "driver") return;

    let cancelled = false;

    const loadDriverDetails = async (): Promise<void> => {
      setIsLoadingDriver(true);
      try {
        const [teslaResponse, ratingResponse] = await Promise.all([
          apiClient.get<MyTesla>("/tesla/me"),
          apiClient.get<DriverRating>("/tesla/rating"),
        ]);
        if (cancelled) return;
        setTesla(teslaResponse.data?.tesla ?? null);
        setRating(ratingResponse.data);
        setDriverError(undefined);
      } catch (caught) {
        if (cancelled) return;
        if (isUnauthorized(caught)) {
          router.replace("/login");
          return;
        }
        setDriverError(
          getErrorMessage(caught, "Could not load your driver details."),
        );
      } finally {
        if (!cancelled) setIsLoadingDriver(false);
      }
    };

    void loadDriverDetails();
    return () => {
      cancelled = true;
    };
  }, [isLoading, user, router]);

  if (isLoading) {
    return (
      <AppShell>
        <p className="text-sm text-ink/60">Checking your session...</p>
      </AppShell>
    );
  }

  if (!user) return null;

  const isDriver = user.role === "driver";
  // Until a keystroke creates a draft, the form shows the session's values.
  const values = draft ?? draftFromUser(user);

  const handleProfileSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    setProfileError(undefined);
    setProfileStatus(undefined);

    const parsed = profileSchema.safeParse(values);
    if (!parsed.success) {
      setProfileError(firstIssue(parsed.error));
      return;
    }

    setIsSavingProfile(true);
    try {
      await updateProfile(parsed.data);
      setDraft(null);
      setProfileStatus("Profile saved.");
    } catch (caught) {
      if (isUnauthorized(caught)) {
        router.replace("/login");
        return;
      }
      setProfileError(getErrorMessage(caught, "Could not save your profile."));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    setPasswordError(undefined);
    setPasswordStatus(undefined);

    const parsed = changePasswordSchema.safeParse(passwords);
    if (!parsed.success) {
      setPasswordError(firstIssue(parsed.error));
      return;
    }

    setIsSavingPassword(true);
    try {
      await changePassword(parsed.data);
      setPasswordStatus("Password updated.");
      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch (caught) {
      if (isUnauthorized(caught)) {
        router.replace("/login");
        return;
      }
      setPasswordError(
        getErrorMessage(caught, "Could not change your password."),
      );
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <header className="flex flex-col gap-1">
          <Eyebrow>{isDriver ? "Driver" : "Passenger"}</Eyebrow>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
            Your profile
          </h1>
          <p className="text-sm text-ink/60">
            Signed in as {user.email}. Edit your details or change your password.
          </p>
        </header>

        <Panel as="article">
          <form
            onSubmit={(event) => void handleProfileSubmit(event)}
            className="flex flex-col gap-5 px-7 py-7"
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg font-semibold text-ink">
                Your details
              </h2>
              <p className="text-xs text-ink/55">
                Your name and email identify you everywhere in the app. The other
                two are optional.
              </p>
            </div>

            <FormError>{profileError}</FormError>
            {profileStatus ? (
              <p role="status" className="text-sm font-medium text-forest">
                {profileStatus}
              </p>
            ) : null}

            <TextInput
              label="Name"
              name="name"
              autoComplete="name"
              value={values.name}
              onChange={(event) =>
                setDraft({ ...values, name: event.target.value })
              }
            />
            <TextInput
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={(event) =>
                setDraft({ ...values, email: event.target.value })
              }
            />
            <TextInput
              label="Mobile number (optional)"
              name="mobileNumber"
              type="tel"
              autoComplete="tel"
              placeholder="+8801XXXXXXXXX"
              value={values.mobileNumber}
              onChange={(event) =>
                setDraft({ ...values, mobileNumber: event.target.value })
              }
              hint="Leave blank to remove it."
            />
            <TextInput
              label="Address (optional)"
              name="address"
              autoComplete="street-address"
              value={values.address}
              onChange={(event) =>
                setDraft({ ...values, address: event.target.value })
              }
              hint="Leave blank to remove it."
            />

            <div>
              <PrimaryButton pending={isSavingProfile}>
                Save changes
              </PrimaryButton>
            </div>
          </form>
        </Panel>

        <Panel as="article">
          <form
            onSubmit={(event) => void handlePasswordSubmit(event)}
            className="flex flex-col gap-5 px-7 py-7"
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg font-semibold text-ink">
                Change password
              </h2>
              <p className="text-xs text-ink/55">
                Confirm your current password, then choose a new one of at least
                8 characters.
              </p>
            </div>

            <FormError>{passwordError}</FormError>
            {passwordStatus ? (
              <p role="status" className="text-sm font-medium text-forest">
                {passwordStatus}
              </p>
            ) : null}

            <TextInput
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              value={passwords.currentPassword}
              onChange={(event) =>
                setPasswords({
                  ...passwords,
                  currentPassword: event.target.value,
                })
              }
            />
            <TextInput
              label="New password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={passwords.newPassword}
              onChange={(event) =>
                setPasswords({ ...passwords, newPassword: event.target.value })
              }
            />
            <TextInput
              label="Repeat new password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={passwords.confirmPassword}
              onChange={(event) =>
                setPasswords({
                  ...passwords,
                  confirmPassword: event.target.value,
                })
              }
            />

            <div>
              <PrimaryButton pending={isSavingPassword}>
                Update password
              </PrimaryButton>
            </div>
          </form>
        </Panel>

        <Panel as="article">
          <div className="flex flex-col gap-4 px-7 py-7">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg font-semibold text-ink">
                Your wallet
              </h2>
              <p className="text-xs text-ink/55">
                {isDriver
                  ? "Your simulated TeslaPay balance."
                  : "Your simulated TeslaPay balance. Add money to pay a fare in the app."}
              </p>
            </div>
            <p className="font-display text-2xl font-semibold tabular-nums text-ink">
              {formatPoysha(user.teslaPayBalancePoysha)}
            </p>
            {/* TeslaPay top-up is the passenger's own; the API restricts the route
                to the passenger role, so a driver is not offered a control that
                would answer 403. */}
            {isDriver ? null : <TeslaPayTopUp />}
          </div>
        </Panel>

        {isDriver ? (
          <Panel as="article">
            <div className="flex flex-col gap-4 px-7 py-7">
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Your Tesla
                </h2>
                <p className="text-xs text-ink/55">
                  The vehicle you offer rides in, and how passengers have rated
                  you.
                </p>
              </div>

              <FormError>{driverError}</FormError>

              {isLoadingDriver ? (
                <Skeleton className="h-16 w-full" label="Loading your Tesla" />
              ) : tesla === null ? (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-sm text-ink/60">
                    You have not registered a Tesla yet.
                  </p>
                  <Link
                    href="/tesla"
                    className="font-display text-sm font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
                  >
                    Register your Tesla
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-display text-xl font-semibold tracking-tight text-ink">
                      {tesla.plate}
                    </span>
                    <span className="text-sm text-ink/60">
                      {tesla.model} &middot; {formatSeats(tesla.capacity)}{" "}
                      &middot;{" "}
                      {tesla.availability === "ONLINE" ? "Online" : "Offline"}
                    </span>
                  </div>
                  <p className="text-sm text-ink/70">
                    {rating === null || rating.averageStars === null
                      ? "No ratings yet."
                      : `${rating.averageStars.toFixed(1)} from ${rating.ratingCount} ${
                          rating.ratingCount === 1 ? "rating" : "ratings"
                        }.`}
                  </p>
                  <Link
                    href="/tesla"
                    className="font-display text-sm font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
                  >
                    Manage availability and requests
                  </Link>
                </div>
              )}
            </div>
          </Panel>
        ) : null}

        <p className="text-xs text-ink/50">
          {isDriver ? (
            <>
              <Link
                className="font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
                href="/trips"
              >
                Trip history
              </Link>
              {" · "}
            </>
          ) : null}
          Back to{" "}
          <Link
            className="font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
            href="/dashboard"
          >
            your dashboard
          </Link>
        </p>
      </div>
    </AppShell>
  );
};

export default ProfilePage;
