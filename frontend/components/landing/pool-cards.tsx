/*
 * Pool cards from the spec (§4, id="route"): the big Route card with the
 * animated converging-roads SVG, the Fare card (÷) and the Last Seat card with
 * its capacity tiles. Grid tracks, no absolute positioning.
 */
import { Armchair, ArrowUpRight, MapPin } from "lucide-react";

export function PoolCards() {
  return (
    <section id="route" aria-label="The route">
      <div className="page-container">
        <div className="landing-pool-grid">
          <article className="glass-card landing-pool-card landing-pool-card-route">
            <p className="landing-eyebrow landing-pool-eyebrow">
              01 / The route
              <ArrowUpRight size={18} />
            </p>

            <h2 className="landing-pool-h2">
              Same direction.
              <br />
              Better together.
            </h2>

            <svg
              viewBox="0 0 540 120"
              className="landing-route-svg"
              role="img"
              aria-label="Two routes converge into one shared corridor"
            >
              <path
                className="route-track"
                d="M25 90 C125 90 140 20 250 20 S390 90 510 45"
                stroke="currentColor"
              />
              <path
                className="route-main route-path"
                d="M25 90 C125 90 140 20 250 20 S390 90 510 45"
                stroke="currentColor"
              />
              <circle cx="25" cy="90" r="7" fill="currentColor" />
              <circle cx="250" cy="20" r="7" fill="currentColor" />
              <circle cx="510" cy="45" r="8" className="route-dot-leaf" />
            </svg>

            <p className="landing-route-labels">
              <span className="inline-flex items-center gap-1">
                <MapPin size={14} /> Gulshan
              </span>
              <span aria-hidden>·</span>
              <span>Shared corridor</span>
              <span aria-hidden>·</span>
              <span>Banani</span>
            </p>

            <p className="landing-pool-foot">
              Compatible routes come together in one ride. A shared stretch of
              road, without the extra detour.
            </p>
          </article>

          <article id="fare" className="glass-card landing-pool-card landing-pool-card-compact">
            <p className="landing-fare-glyph" aria-hidden>
              ÷
            </p>
            <h3 className="landing-pool-card-title">A fair share.</h3>
            <p className="landing-pool-card-text">
              A fare fixed when you request. No surge theatre, no mid-ride
              surprises.
            </p>
          </article>

          <article className="glass-card landing-pool-card landing-pool-card-compact">
            <div className="landing-seat-tiles" aria-label="Seat capacity: three of four seats filled">
              {[0, 1, 2].map((i) => (
                <span key={i} className="landing-seat-tile landing-seat-tile-filled">
                  <Armchair size={24} strokeWidth={1.6} />
                </span>
              ))}
              <span className="landing-seat-tile landing-seat-tile-open">
                <Armchair size={24} strokeWidth={1.6} />
              </span>
            </div>
            <h3 className="landing-pool-card-title">Every seat counts.</h3>
            <p className="landing-pool-card-text">
              Capacity is held at the source, so the pool is never overbooked.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}