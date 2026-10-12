/*
 * The landing page, rebuilt to `dhaka-tesla-pool-frontend-spec.md`: sticky
 * glass header, hero with the rickshaw photograph, glass pool cards, how-it-works
 * cards and the dark footer. Booking/account CTAs open the disclaimer dialog.
 * This file and its subtree own `app/landing.css`; the rest of the app keeps the
 * Kinetic light theme untouched.
 */
import "@/app/landing.css";
import { Header } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { PoolCards } from "@/components/landing/pool-cards";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Footer } from "@/components/landing/footer";

export function LandingPage() {
  return (
    <div className="landing">
      <Header />
      <main>
        <Hero />
        <PoolCards />
        <HowItWorks />
      </main>
      <Footer />
    </div>
  );
}