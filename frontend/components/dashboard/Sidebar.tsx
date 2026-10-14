"use client";

import {
  CarFront,
  History,
  Home,
  LogOut,
  Route,
  UserRound,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

/**
 * The 88px floating navigation rail.
 *
 * Fixed width, vertically centred content, and the identity-and-exit pair pushed to
 * the bottom with `mt-auto` so it sits on the rail's floor rather than under the links.
 *
 * The rail is role-aware, because the two roles share one identity but not one set
 * of screens: a passenger rides (`/rides`), a driver serves requests (`/tesla`) and
 * reviews finished work (`/trips`). Both lead to Home and to the profile, which is
 * the one screen they genuinely have in common.
 *
 * The floor carries the identity and the exit: the avatar opens the profile, and the
 * sign-out button below it ends the session. The exit has to live here because every
 * route the rail frames is a bare one — `chrome.tsx` withholds the global navbar, and
 * with it the navbar's own sign-out — so without this a signed-in user has no way out
 * of their own screens.
 *
 * The design's fourth item, Wallet, is still absent. Unlike Profile — which now has
 * a real `/profile` page behind it — there is no `/wallet` route, and a nav item
 * that navigates nowhere is a defect in a working product, not a placeholder. Wallet
 * top-ups are reachable from the passenger dashboard's own balance control.
 */
export const Sidebar = () => {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const links =
    user?.role === "driver"
      ? [
          { href: "/dashboard", label: "Home", icon: Home },
          { href: "/tesla", label: "Requests", icon: CarFront },
          { href: "/trips", label: "History", icon: History },
          { href: "/profile", label: "Profile", icon: UserRound },
        ]
      : [
          { href: "/dashboard", label: "Home", icon: Home },
          { href: "/rides", label: "My rides", icon: Route },
          { href: "/profile", label: "Profile", icon: UserRound },
        ];

  const initials =
    user?.name
      .split(" ")
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") ?? "";

  return (
    <aside className="sticky top-6 h-[calc(100vh-3rem)] w-[88px] shrink-0 flex flex-col items-center rounded-[28px] border border-ink/7 bg-white/92 py-[26px] shadow-[0_18px_50px_color-mix(in_oklab,var(--color-ink)_6%,transparent)] max-[700px]:hidden">
      <Link
        href="/dashboard"
        aria-label="Dhaka Tesla Pool home"
        title="Dhaka Tesla Pool"
        className="grid size-11 place-items-center rounded-[15px] border border-mint/25 bg-mint/13 text-forest"
      >
        <Zap size={19} strokeWidth={2.5} />
      </Link>

      <nav aria-label="Main" className="mt-10 flex flex-col gap-3">
        {links.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              title={label}
              aria-current={active ? "page" : undefined}
              className={[
                "grid size-[46px] place-items-center rounded-[15px] transition duration-200",
                "hover:-translate-y-0.5 hover:bg-ink/5 hover:text-forest",
                active
                  ? "bg-forest text-paper shadow-[0_8px_20px_color-mix(in_oklab,var(--color-forest)_22%,transparent)] hover:bg-forest hover:text-paper"
                  : "text-forest/42",
              ].join(" ")}
            >
              <Icon size={19} />
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col items-center gap-3">
        <Link
          href="/profile"
          aria-label="Open profile"
          title={user?.name ?? "Profile"}
          className="grid size-[42px] place-items-center rounded-full border border-forest/12 bg-forest/6 font-display text-[11px] font-bold text-forest"
        >
          {initials}
        </Link>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
          className="grid size-[46px] place-items-center rounded-[15px] text-forest/42 transition duration-200 hover:-translate-y-0.5 hover:bg-ink/5 hover:text-forest"
        >
          <LogOut size={19} />
        </button>
      </div>
    </aside>
  );
};