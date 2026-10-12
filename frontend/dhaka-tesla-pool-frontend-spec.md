Here's the complete design specification for the Dhaka Tesla Pool landing page — everything you need to rebuild it exactly in opencode.



1. Design Tokens (CSS variables, :root)


--radius: 1.5rem;                    /* base radius for cards */
--background: #eaf6ef;               /* pale mint page background */
--foreground: #0e3327;               /* deep forest green text */
--card: rgb(255 255 255 / 65%);      /* translucent white card fill */
--card-foreground: #0e3327;
--popover: #eaf6ef;
--popover-foreground: #0e3327;
--primary: #0e3327;                  /* dark green = buttons, logo mark */
--primary-foreground: #ffffff;
--secondary: rgb(255 255 255 / 60%);
--secondary-foreground: #0e3327;
--muted: rgb(14 51 39 / 6%);
--muted-foreground: rgb(14 51 39 / 72%);
--accent: #123a2c;
--accent-foreground: #ffffff;
--border: rgb(14 51 39 / 9%);
--input: rgb(14 51 39 / 20%);
--ring: #2fae6a;
--leaf: #2fae6a;                     /* bright green accent (dots, end pin) */
--footer: #0b261d;                   /* near-black green footer */
--footer-foreground: #ffffff;
--shadow-glass: 0 8px 28px -20px rgb(14 51 39 / 20%);



2. Typography




Headings (h1/h2/h3, logo, footer brand): Space Grotesk, weights 400–700


Body/UI: Inter, weights 400–600


Load via Google Fonts:
https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600&display=swap (with preconnects to fonts.googleapis.com and fonts.gstatic.com)


Hero title: 64px / line-height 1.04 / bold; 56px below 1024px; 44px below 640px


Section titles: 30px semibold; footer headline: 36px (48px on lg)


Eyebrow labels: 12px, medium weight, muted color




3. Global CSS utilities


html { scroll-behavior: smooth; scroll-padding-top: 100px; }
.glass-card {
  border: 1px solid var(--border);
  background: var(--card);
  backdrop-filter: blur(20px);
  box-shadow: var(--shadow-glass);
  border-radius: var(--radius);       /* 24px */
}
.page-container { max-width: 1200px; margin-inline: auto; padding-inline: 32px; }
/* below 640px: padding-inline: 20px */
.hero-photo { aspect-ratio: 4/5; max-height: 560px; width: 100%; object-fit: cover; border-radius: 28px; }
/* below 1024px: max-height 480px; below 640px: aspect-ratio 4/3, no max-height */
.arrival { animation: arrival 700ms ease-out both; }
@keyframes arrival { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
.route-path { stroke-dasharray: 5 7; animation: route-travel 8s linear infinite; }
@keyframes route-travel { to { stroke-dashoffset: -96; } }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after { animation: none !important; transition: none !important; }
}



4. Page structure (single route /)



Header — sticky top, z-30, background: #eaf6ef at 85% opacity + backdrop-blur-xl, bottom border --border, min-height 80px.





Left: logo mark — 36×36px square, 10px radius, --primary bg, white "T" in Space Grotesk 18px semibold — plus "Dhaka Tesla Pool" (Space Grotesk, 14px semibold, 16px on sm+).


Center nav (hidden below 768px): "The route" → #route, "How it works" → #how, "Fare" → #fare; link style: muted-foreground, hover → foreground, gap 32px.


Right: "Book a seat" pill button (h-36px, full radius, px-16px, primary bg, no shadow) + hamburger icon button (mobile only, toggles a wrapping nav row with top border, py-20px, gap-24px).





Hero — two-column grid on lg (1.05fr / 0.95fr, gap 64px, py-56px; stacked with gap 40px, py-40px below). Both halves get the .arrival fade-up animation.





Left: pill badge (border + card bg, full radius, px-12 py-6, 12px text, muted) containing a 6px --leaf dot + "Shared-seat Tesla rides · Dhaka". H1: "Share a seat. / Split the fare." (line break after "seat."). Paragraph (16px, relaxed, muted, max 43ch): "One Tesla, several riders, one honest split along the route. No surge, no guessing — just the seat you need and the fare you pay." Buttons (h-44px, px-24px, full radius): primary "Book a seat" with ArrowUpRight icon; outline "How the pool works" linking to #how.


Right: hero image — the illustrated white electric three-wheeler on a leafy Gulshan avenue at golden hour (1024×1280, fetchPriority="high"), styled by .hero-photo.





Pool cards (id="route") — 6-column grid on md+, gap 16px, padding-bottom 24px:





Card 1 "01 / THE ROUTE" (col-span 4, row-span 2, p-28/32px): eyebrow + ArrowUpRight icon row; H2 "Same direction. / Better together." (30px); an SVG (viewBox 0 0 540 120, h-112px, full width, primary color) with a wide faint track (stroke-width 14, opacity .12) and an animated dashed route path (M25 90 C125 90 140 20 250 20 S390 90 510 45, stroke-width 2, .route-path animation), three dots (r=7, r=7, r=8 — last one --leaf); label row: MapPin icon + "Gulshan" | "Shared corridor" (muted) | "Banani"; footer text (14px, muted, max 49ch): "Compatible routes come together in one ride. A shared stretch of road, without the extra detour."


Card 2 "02 / THE FARE" (id="fare", col-span 2, p-28px): "÷" glyph in Space Grotesk 48px + "A fair share." (20px semibold); text: "A fare fixed when you request. No surge theatre, no mid-ride surprises."


Card 3 "03 / THE LAST SEAT" (col-span 2, p-28px): four 44px-tall seat tiles (8px radius, gap 12px) with Armchair icons (strokeWidth 1.6) — first three filled --primary with white icon, fourth dashed border primary/40 with muted icon; text: "Every seat counts. Capacity is held at the source, so the pool is never overbooked."





How it works (id="how", py-56/64px):





Header row: eyebrow "A SHARED JOURNEY, IN THREE STEPS" + H2 "How the pool works" (30px), right-aligned caption "Pickup. Match. Go." (14px muted).


3 glass cards (md: 3 cols, p-28px): "01 / Pickup — Set a point along a corridor. The pool meets you there, not at a fixed stop." / "02 / Match & price — Compatible riders merge into one ride, with the fare fixed at the moment you request." / "03 / Ride — A shared seat and a split fare, with clear ride status from pickup to arrival." (number 12px muted, title 20px semibold mt-16px, text 14px muted mt-12px).


4 glass cards (sm: 2 cols, md: 4 cols, p-24px): "Ride matching — Compatible routes come together in one pool." / "Fare integrity — The fare stays fixed — never mid-ride surprises." / "Seat capacity — A seat is held at the source. No overbooked pools." / "Honest status — The rider and driver see the same ride state." (title 14px semibold, text 14px muted).





Footer — --footer bg, white text, mt-24px, py-56/64px.





Eyebrow: "DHAKA · A SHARED WAY FORWARD" (12px, white 60%). H2: "A city in motion?" (36/48px). Text (14px, white 65%, max 42ch): "Your route is inside it. Share a seat, and keep the city moving."


Buttons: "Create account" (white bg, primary text, pill, ArrowUpRight) and "Sign in" (outline, border white 25%, transparent bg, hover white 10%).


Bottom bar (mt-48px, top border white 15%, pt-24px, 12px, white 55%): "Dhaka Tesla Pool" (Space Grotesk 14px medium, white 85%) | "Shared-seat Tesla rides across Dhaka".





Dialog (opens from Book a seat / Create account / Sign in): width calc(100% - 2rem), 24px radius, p-32px; overlay = foreground at 60% + backdrop blur. Title = the action name (Space Grotesk 24px). Body: "Booking and accounts aren't connected to this preview yet. Your original website's services will need to be connected before you can continue." Button: "Back to the pool" (full radius).



5. Meta / SEO




Title: "Dhaka Tesla Pool — Share a seat. Split the fare."


Description: "Explore shared-seat Tesla rides in Dhaka. Compatible routes, upfront fares, and seats held with care."


OG: same title, description "One Tesla, a shared route, and an honest fare. Discover the Dhaka Tesla Pool.", og:type: website, twitter:card: summary_large_image.




6. Behavior notes




All booking/account buttons open the disclaimer dialog (no real backend).


Anchor links smooth-scroll with 100px top offset (clears the sticky header).


Mobile menu is a simple toggle; no page has horizontal overflow at 390px.


Cards use intrinsic grid tracks (col-span/row-span), never absolute positioning.