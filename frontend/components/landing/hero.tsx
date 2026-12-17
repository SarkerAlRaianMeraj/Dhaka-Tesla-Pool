import { HeroMap } from "./hero-map";

/**
 * The hero: the Bangla line, the headline and two calls to action, beside the
 * map card where the shared ride plays out. Server-rendered; only the map is a
 * client component.
 */
export const Hero = () => (
  <section id="top" aria-label="Hero" className="lp-container lp-hero">
    <div className="lp-hero-copy">
      <p lang="bn" className="lp-hero-bangla">
        একসাথে চলুন, ভাড়া ভাগ করুন
      </p>
      <h1 className="lp-hero-h1">
        Share a seat.
        <br />
        Split the fare.
      </h1>
      <p className="lp-hero-text">
        One Tesla, several riders, one honest fare along the route. Share the ride and
        your distance charge drops 20%.
      </p>
      <div className="lp-hero-actions">
        <a className="lp-btn lp-btn-solid" href="#fare">
          Check my fare
        </a>
        <a className="lp-btn lp-btn-ghost" href="#how">
          How the pool works
        </a>
      </div>
    </div>
    <HeroMap />
  </section>
);
