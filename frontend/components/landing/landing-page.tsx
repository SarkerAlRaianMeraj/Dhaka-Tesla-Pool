/*
 * The landing page, rebuilt to `docs/landing-reference.html`: header, hero with
 * the shared-ride map, the route cards, the fare calculator, how the pool works
 * and the night footer. It renders straight away and never waits on the API: no
 * section reads the session. This tree owns `app/landing.css`.
 */
import "@/app/landing.css";
import { FareCalculator } from "./fare-calculator";
import { Footer } from "./footer";
import { Header } from "./header";
import { Hero } from "./hero";
import { HowItWorks } from "./how-it-works";
import { PoolCards } from "./pool-cards";
import { RideProvider } from "./ride-context";
import { RiseObserver } from "./rise-observer";

export const LandingPage = () => (
  <div className="landing">
    <Header />
    <main>
      {/* The hero and the route cards share one ride, so they share one provider. */}
      <RideProvider>
        <Hero />
        <PoolCards />
      </RideProvider>
      <FareCalculator />
      <HowItWorks />
    </main>
    <Footer />
    <RiseObserver />
  </div>
);
