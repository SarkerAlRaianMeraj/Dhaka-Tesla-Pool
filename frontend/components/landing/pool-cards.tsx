import { RideCards } from "./ride-cards";

const GULSHAN_LEG = "M50 52 C180 52 220 112 330 112";
const BANANI_LEG = "M50 172 C180 172 220 112 330 112";

/**
 * The route section (#route): two riders' routes merge into one shared corridor,
 * beside the two cards that follow the hero ride. The merging-routes artwork is
 * pure CSS animation, so this part stays a server component.
 */
export const PoolCards = () => (
  <section id="route" aria-label="The route" className="lp-container lp-route">
    <article data-rise className="lp-card lp-route-card">
      <h2 className="lp-route-h2">
        Same direction.
        <br />
        Better together.
      </h2>
      <svg
        viewBox="0 0 620 220"
        role="img"
        aria-label="A rider from Gulshan and a rider from Banani merge into one shared corridor"
        className="lp-route-svg"
      >
        <g fill="none" strokeLinecap="round">
          <path d="M50 52 C180 52 220 112 330 112 H560" stroke="#e0ede6" strokeWidth="22" />
          <path d={BANANI_LEG} stroke="#e0ede6" strokeWidth="22" />
          <path className="lp-dash-14" d={GULSHAN_LEG} stroke="#e4572e" strokeWidth="3" strokeDasharray="10 12" />
          <path className="lp-dash-14" d={BANANI_LEG} stroke="#2a6fc9" strokeWidth="3" strokeDasharray="10 12" />
          <path className="lp-dash-14" d="M330 112 H560" stroke="#1f9a5b" strokeWidth="5" strokeDasharray="10 12" />
        </g>
        <g className="lp-merge" style={{ offsetPath: `path('${GULSHAN_LEG}')` }}>
          <circle r="14" fill="#e4572e" stroke="#ffffff" strokeWidth="4" />
        </g>
        <g className="lp-merge" style={{ offsetPath: `path('${BANANI_LEG}')` }}>
          <circle r="14" fill="#2a6fc9" stroke="#ffffff" strokeWidth="4" />
        </g>
        <g className="lp-shared" style={{ offsetPath: "path('M330 112 H540')" }}>
          <rect x="-32" y="-17" width="64" height="34" rx="14" fill="#0f3527" stroke="#ffffff" strokeWidth="3" />
          <circle cx="-9" cy="0" r="8" fill="#e4572e" />
          <circle cx="11" cy="0" r="8" fill="#2a6fc9" />
        </g>
        <circle cx="50" cy="52" r="9" fill="#ffffff" stroke="#0f3527" strokeWidth="5" />
        <circle cx="50" cy="172" r="9" fill="#ffffff" stroke="#0f3527" strokeWidth="5" />
        <circle cx="566" cy="112" r="11" fill="#ffc24a" stroke="#0f3527" strokeWidth="5" />
        <g fontFamily="var(--font-figtree), sans-serif" fontSize="16" fontWeight="600" fill="#0f3527">
          <text x="38" y="28">
            Gulshan
          </text>
          <text x="38" y="206">
            Banani
          </text>
          <text x="445" y="84" textAnchor="middle">
            Shared corridor
          </text>
        </g>
      </svg>
      <p className="lp-route-text">
        Compatible routes come together in one ride. A shared stretch of road, without
        the extra detour.
      </p>
    </article>
    <RideCards />
  </section>
);
