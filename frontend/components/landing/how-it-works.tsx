/**
 * How the pool works (#how): three illustrated cards, Pickup, Match and price,
 * and Ride. The artwork is the reference's, animated with CSS keyframes only, so
 * this stays a server component.
 */
export const HowItWorks = () => (
  <section id="how" aria-labelledby="lp-how-title" className="lp-container lp-how">
    <h2 id="lp-how-title" className="lp-section-h2">
      How the pool works
    </h2>
    <div className="lp-how-grid">
      <article data-rise className="lp-card lp-how-card">
        <svg viewBox="0 0 360 180" aria-hidden="true" className="lp-how-art" style={{ background: "#cfe9d9" }}>
          <defs>
            <pattern
              id="lp-how-blocks"
              width="92"
              height="76"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-12)"
            >
              <rect x="6" y="6" width="34" height="26" rx="4" fill="#bddfca" />
              <rect x="48" y="6" width="36" height="40" rx="4" fill="#c5e4d1" />
              <rect x="6" y="40" width="34" height="28" rx="4" fill="#c5e4d1" />
              <rect x="48" y="54" width="36" height="14" rx="4" fill="#b4dac3" />
            </pattern>
          </defs>
          <rect width="360" height="180" fill="url(#lp-how-blocks)" />
          <path d="M-10 132 C90 108 150 150 220 122 S320 80 370 88" fill="none" stroke="#ffffff" strokeWidth="24" />
          <path
            className="lp-dash-14"
            d="M-10 132 C90 108 150 150 220 122 S320 80 370 88"
            fill="none"
            stroke="#1f9a5b"
            strokeWidth="4"
            strokeDasharray="10 12"
          />
          <circle
            className="lp-ping-24"
            cx="182"
            cy="133"
            r="16"
            fill="#e4572e"
            opacity=".35"
            style={{ transformOrigin: "182px 133px" }}
          />
          <g className="lp-drop">
            <path
              d="M182 133 C160 104 154 94 154 80 a28 28 0 0 1 56 0 C210 94 204 104 182 133Z"
              fill="#e4572e"
              stroke="#ffffff"
              strokeWidth="4"
            />
            <circle cx="182" cy="80" r="10" fill="#ffffff" />
          </g>
        </svg>
        <div className="lp-how-body">
          <h3 className="lp-how-title">Pickup</h3>
          <p className="lp-card-text">
            Set a point along a corridor. The pool meets you there, not at a fixed stop.
          </p>
        </div>
      </article>

      <article data-rise className="lp-card lp-how-card">
        <svg viewBox="0 0 360 180" aria-hidden="true" className="lp-how-art" style={{ background: "#ffd98a" }}>
          <g className="lp-from-left">
            <circle cx="146" cy="76" r="38" fill="#e4572e" stroke="#ffffff" strokeWidth="5" />
            <circle cx="146" cy="66" r="11" fill="#ffffff" />
            <path d="M124 96a22 18 0 0 1 44 0Z" fill="#ffffff" />
          </g>
          <g className="lp-from-right">
            <circle cx="214" cy="76" r="38" fill="#2a6fc9" stroke="#ffffff" strokeWidth="5" />
            <circle cx="214" cy="66" r="11" fill="#ffffff" />
            <path d="M192 96a22 18 0 0 1 44 0Z" fill="#ffffff" />
          </g>
          <g className="lp-tag" style={{ transformOrigin: "180px 140px" }}>
            <rect x="122" y="122" width="116" height="36" rx="18" fill="#0f3527" />
            <text
              x="180"
              y="146"
              textAnchor="middle"
              fontFamily="var(--font-figtree), sans-serif"
              fontSize="16"
              fontWeight="600"
              fill="#ffffff"
            >
              Fare fixed
            </text>
          </g>
        </svg>
        <div className="lp-how-body">
          <h3 className="lp-how-title">Match and price</h3>
          <p className="lp-card-text">
            Compatible riders merge into one ride, with your fare shown before you book.
          </p>
        </div>
      </article>

      <article data-rise className="lp-card lp-how-card">
        <svg viewBox="0 0 360 180" aria-hidden="true" className="lp-how-art" style={{ background: "#9fd3ea" }}>
          <circle cx="292" cy="44" r="20" fill="#ffc24a" />
          <g fill="#7fbdd8">
            <path d="M20 132V70h44v62Z M74 132V46h38v86Z M122 132V82h52v50Z M186 132V58h40v74Z M238 132V88h50v44Z M300 132V74h40v58Z" />
          </g>
          <rect y="132" width="360" height="48" fill="#0f3527" />
          <path className="lp-dash-10" d="M0 160H360" stroke="#6fae90" strokeWidth="3" strokeDasharray="14 8" />
          <g className="lp-drive">
            <g className="lp-bump">
              <path
                d="M4 134 Q3 124 18 122 L34 110 Q38 106 48 106 H66 Q76 106 84 113 L94 121 Q114 123 116 132 Q117 137 110 137 H10 Q4 137 4 134Z"
                fill="#ffffff"
              />
              <path d="M30 121 L40 112 Q43 110 48 110 H56 V121Z M61 110 H66 Q74 110 79 115 L85 121 H61Z" fill="#1a6b4a" />
            </g>
            <circle cx="29" cy="137" r="9" fill="#0a1f17" stroke="#b9d8c8" strokeWidth="3" />
            <circle cx="93" cy="137" r="9" fill="#0a1f17" stroke="#b9d8c8" strokeWidth="3" />
          </g>
        </svg>
        <div className="lp-how-body">
          <h3 className="lp-how-title">Ride</h3>
          <p className="lp-card-text">
            A shared seat and a split fare, with the same live status for you and the driver.
          </p>
        </div>
      </article>
    </div>
  </section>
);
