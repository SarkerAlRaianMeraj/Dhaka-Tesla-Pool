import Link from "next/link";

/**
 * The night footer: the closing line, the account links, and Dhaka's skyline with
 * a metro train and traffic moving on CSS keyframes. A server component.
 */
export const Footer = () => (
  <footer className="lp-footer">
    <div className="lp-footer-inner">
      <h2 className="lp-footer-h2">A city in motion.</h2>
      <p className="lp-footer-text">
        Your route is inside it. Share a seat, and keep the city moving.
      </p>
      <div className="lp-footer-actions">
        <Link className="lp-footer-btn lp-footer-btn-light" href="/register">
          Create account
        </Link>
        <Link className="lp-footer-btn lp-footer-btn-outline" href="/login">
          Sign in
        </Link>
      </div>
    </div>
    <svg
      viewBox="0 0 1440 360"
      preserveAspectRatio="xMidYMax slice"
      role="img"
      aria-label="Dhaka skyline at night with a metro train and moving traffic"
      className="lp-footer-skyline"
    >
      <defs>
        <pattern id="lp-windows-1" width="26" height="30" patternUnits="userSpaceOnUse">
          <rect x="7" y="8" width="10" height="13" fill="#ffc24a" />
        </pattern>
        <pattern id="lp-windows-2" width="66" height="72" patternUnits="userSpaceOnUse">
          <rect x="8" y="10" width="12" height="14" fill="#ffd98a" />
          <rect x="40" y="10" width="12" height="14" fill="#35566a" />
          <rect x="8" y="44" width="12" height="14" fill="#35566a" />
          <rect x="40" y="44" width="12" height="14" fill="#ffc24a" />
        </pattern>
      </defs>
      <circle cx="968" cy="58" r="38" fill="#fff1c9" />
      <path
        d="M0 360V170h90v-40h80v60h70V90h100v70h60v-50h110v80h70V70h90v90h90v-60h100v80h80V110h90v60h70V60h100v110h90v-50h100v70h50v170Z"
        fill="#12313f"
      />
      <g fill="#1b4254">
        <path d="M40 360V150h120v210Z M230 360V110h96v250Z M420 360V170h150v190Z M640 360V100h100v260Z M810 360V150h130v210Z M1010 360V120h86v240Z M1200 360V160h150v200Z" />
        <path d="M686 100V64h6v36Z M274 110V84h5v26Z M1050 120V88h5v32Z" />
      </g>
      <g fill="url(#lp-windows-2)">
        <path d="M66 150h92v108H66Z M429 178h126v80H429Z M825 152h99v106H825Z M1221 170h99v88h-99Z" />
      </g>
      <g fill="url(#lp-windows-1)" opacity="0.85">
        <path d="M234 120h78v138h-78Z M650 120h78v138h-78Z M1014 130h78v128h-78Z" />
      </g>
      <rect x="0" y="258" width="1440" height="14" fill="#5d7f90" />
      <g fill="#48697a">
        <path d="M100 272h26v44h-26Z M340 272h26v44h-26Z M580 272h26v44h-26Z M820 272h26v44h-26Z M1060 272h26v44h-26Z M1300 272h26v44h-26Z" />
      </g>
      <g className="lp-metro">
        <path d="M0 226h430q38 0 52 30H0Z" fill="#e9f2f5" />
        <path
          d="M12 233h52v12H12Z M76 233h52v12H76Z M152 233h52v12h-52Z M216 233h52v12h-52Z M292 233h52v12h-52Z M356 233h52v12h-52Z"
          fill="#1b4254"
        />
        <path d="M0 249h478l4 7H0Z" fill="#1f9a5b" />
      </g>
      <rect x="0" y="312" width="1440" height="48" fill="#061219" />
      <path d="M0 336H1440" stroke="#48697a" strokeWidth="2" strokeDasharray="30 26" />
      <g className="lp-east lp-east-a">
        <path d="M58 322l90 -6v18l-90 -4Z" fill="#ffe39a" opacity=".35" />
        <rect width="60" height="13" y="318" rx="6" fill="#ffffff" />
        <path d="M14 318l8 -8h20l9 8Z" fill="#9fc4d4" />
      </g>
      <g className="lp-east lp-east-b">
        <path d="M58 322l90 -6v18l-90 -4Z" fill="#ffe39a" opacity=".35" />
        <rect width="60" height="13" y="318" rx="6" fill="#e4572e" />
        <path d="M14 318l8 -8h20l9 8Z" fill="#9fc4d4" />
      </g>
      <g className="lp-west lp-west-a">
        <path d="M2 346l-90 -6v18l90 -4Z" fill="#ffe39a" opacity=".35" />
        <rect width="60" height="13" y="342" rx="6" fill="#ffc24a" />
        <path d="M9 342l9 -8h20l8 8Z" fill="#9fc4d4" />
      </g>
      <g className="lp-west lp-west-b">
        <path d="M2 346l-90 -6v18l90 -4Z" fill="#ffe39a" opacity=".35" />
        <rect width="60" height="13" y="342" rx="6" fill="#2a9d66" />
        <path d="M9 342l9 -8h20l8 8Z" fill="#9fc4d4" />
      </g>
    </svg>
    <div className="lp-footer-bar">
      <div className="lp-footer-bar-inner">
        <span>Dhaka Tesla Pool</span>
        <span>Shared-seat Tesla rides across Dhaka</span>
      </div>
    </div>
  </footer>
);
