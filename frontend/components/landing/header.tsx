/** The landing header: the logo, three in-page links and the booking button. */
export const Header = () => (
  <header className="lp-container lp-header">
    <a href="#top" className="lp-logo">
      <span aria-hidden="true" className="lp-logo-mark">
        T
      </span>
      Dhaka Tesla Pool
    </a>
    <nav aria-label="Main" className="lp-nav">
      <a href="#route" className="lp-nav-link">
        The route
      </a>
      <a href="#fare" className="lp-nav-link">
        Fare
      </a>
      <a href="#how" className="lp-nav-link">
        How it works
      </a>
      <a href="#fare" className="lp-btn-small lp-btn-solid">
        Book a seat
      </a>
    </nav>
  </header>
);
