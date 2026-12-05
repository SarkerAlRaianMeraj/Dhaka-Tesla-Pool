# Dhaka Tesla Pool

**Share a seat. Split the fare. Survive Dhaka traffic.**

A ride-pooling MVP: passengers request multi-seat rides, a driver's Tesla can serve several passengers on compatible routes at once, and each passenger sees only their own fare and status.

> **Repository authorship.** The first 23 commits, up to and including the Phase 1 course-standards merge, were authored under a second GitHub account (`sania1234567890`) used during early development. Every commit from this point on is authored by `SarkerAlRaianMeraj`. History was deliberately not rewritten, because re-authoring would have invalidated every existing commit hash and the merge structure for no benefit to the code.

> **Project status — Phases 0–8 complete (reproducibility and delivery).** Sign up, sign in, and land on a role-aware home screen; the eight Dhaka zones are served by the API. A passenger can price a journey, request a ride, list their rides, open one, join a matching pool, watch it move through arrival, departure and completion, settle by Cash or TeslaPay, and rate the driver. A driver can register the Tesla they drive, toggle its availability, see only the requests it can serve, claim seats into a pool up to the Tesla's capacity, and drive the pool through its lifecycle. Both roles can edit their own profile — name, email, an optional mobile number and address — and change their password, and a driver has a history of completed trips. Phase 7 closes the cross-cutting layer underneath all of it: one error envelope, request-id access logging, and a global rate limit. Phase 8 makes the whole system reproducible: a demo seed drives the real services to build the brief's cast and a workable pooled scenario, and Compose runs the migrations and then that seed before the API, so an empty machine reaches a populated demo with one command. See [`PROJECT_PLAN.md`](PROJECT_PLAN.md) for the phase-by-phase delivery plan and its acceptance gates.
>
> *How Phase 2 was verified:* both apps build and lint clean; the three fares PRD §6.2 publishes are produced exactly from the seeded zone coordinates (35700, 33000, and 37950 poysha, with 34560 pooled); `POST /rides/quote` was confirmed against the database to write no rows, repeatedly; the schema's constraints were confirmed behaviourally rather than by reading `CREATE TABLE`, so an unknown status, a same-zone request, and 9 seats are all refused by PostgreSQL itself; another passenger's ride returns 404 rather than 403, and cancelling twice returns 409. The interactive browser pass — register → sign in → dashboard → price → request → list → detail → cancel → sign out — was run in headless Chrome and every screen, fare, and status was confirmed against the rendered DOM, including that the session cookie is not readable by scripts.
>
> *How Phase 3 was verified:* both apps build and lint clean. The matching rule in PRD §6.1 was transcribed into a pure predicate and exercised against the Mohakhali/Dhanmondi case the PRD names, plus its opposites; the seven cases pass as `backend/src/tesla/matching.spec.ts`, the one test file in Phases 1–8, kept because PRD §5.4 traces user story D3 to a matching unit (see `AI_USAGE.md`). The `teslas` table's constraints were confirmed behaviourally rather than by reading `CREATE TABLE`: eight simultaneous registrations from one driver yield exactly one row, a duplicate plate from a second driver is refused, capacity outside 1–3 and an unknown availability are both refused by PostgreSQL itself. Over the live API, registration trims and upper-cases the plate, defaults capacity to 3 and availability to `OFFLINE`, refuses a second Tesla with 409 in words rather than a constraint error, and lets the driver move availability both ways; every Tesla endpoint answers 403 to a passenger and 401 to an anonymous caller; and the feed lists only `REQUESTED` rides, exposes no passenger identity, and labels both zones on every row. The interactive browser pass — anonymous redirect to sign in → sign in → dashboard → open the Tesla card → register → toggle online → read the feed → full reload → passenger redirected away — was run in headless Chrome against the production build, and every screen was confirmed against the rendered DOM, including that the Tesla survives a reload as server state and that the two `401`s in the console are the expected anonymous session probe rather than faults.
>
> *How Phases 4–6 were verified:* each landed on its own behind the same gate. Phase 4 (pooling and capacity) shipped a committed e2e suite — the second approved exception to the no-test-files rule — because seat capacity under concurrency is the one rule a browser pass cannot vote on; its claim path is the pessimistic lock plus a database `CHECK` (D5, D13). Phase 5 added the driver lifecycle and a final fare frozen at `STARTED`, with every transition appended to `ride_status_history`. Phase 6 added Cash and simulated-TeslaPay settlement with a per-account balance and one rating per completed ride, both defended by unique indexes so a retry cannot double-charge or double-rate.
>
> *How Phase 7 was verified:* the backend builds and lints clean, with 22 unit tests and 18 e2e tests across three suites green. The hardening slice was then exercised against the live API on the test database rather than read from the code. **342 assertions** across the full route matrix confirm isolation at every endpoint: anonymous callers get 401 and signed-in callers in the wrong role get 403 on every protected route; a second passenger gets 404 for every read and write on a ride they do not own and never sees it in their own list; wallet balances are per account; the driver's request feed and the passenger's ride view carry no other account's identity; and a duplicate plate is refused 409. Every error shape — 400 validation, 401, 403, 404 and 409 — was confirmed to carry the same envelope (`statusCode`, `code`, `message`, `method`, `path`, `requestId`, `timestamp`). A second run with a deliberately small ceiling proved the limiter: `GET /health` was never throttled across repeated calls, a route's sixth request was refused 429 with code `TOO_MANY_REQUESTS` and a `Retry-After` header, and the credentials tier outlasted the global one before refusing the eleventh attempt. The access log was then read back to confirm that a valid `x-request-id` is echoed and logged verbatim while a value with illegal characters is replaced with a fresh UUID. Phase 7 changes no frontend file: the envelope only *adds* fields and keeps `message`'s existing type, so `frontend/lib/apiClient.ts` needed no change.
>
> *How Phase 8 was verified:* both apps build and lint clean with 22 unit tests green. The seed was exercised against a throwaway database rather than read: a fresh database was migrated and seeded, and the resulting scenario was asserted over the live API in **31 checks** — every demo account signs in, Nusrat's completed ride shows the discounted Tk 345.60 with its TeslaPay payment and five-star rating, Rafiq's shows Tk 324.00 by cash rated four, Shirin's ride sits `ACCEPTED` with its estimate frozen at Tk 379.50, Bullet is online with a 4.5 average over two ratings, and the pool manifest shows Shirin at 1 of 3 seats. The seeded pool was then driven forward live — a second passenger joined (2 of 3), the driver arrived and started, and every fare was recomputed at `STARTED` to the discounted figures — which is what makes the scenario *workable* rather than merely present. The seed's safety rails were exercised too: it is a no-op without `SEED_DEMO_SCENARIO=true`, refuses `NODE_ENV=production` without `--force` (exit 1), and exits unchanged on a second run. The whole stack was then run for real with `docker compose up --build`: `db` reached healthy, the one-shot `migrate` exited 0 after applying all 8 migrations, the one-shot `seed` exited 0 producing the same scenario, and `api` and `web` came up healthy — the full `db → migrate → seed → api → web` ordering proven, not just reviewed. Against that running stack the health probe reported the database up, all four accounts signed in over HTTP, and every screen's data was confirmed (Bullet online with a 4.5 average, the FORMING pool at Tk 379.50, Nusrat's Tk 345.60 TeslaPay completion and Rafiq's Tk 324.00 cash completion); a second `docker compose up` re-ran both one-shots as no-ops (`no pending migrations`; `Demo data already present`) with the row counts unchanged, so the demo is safe to re-run against a persisted volume.
>
> *Not yet verified:* the page-by-page walkthrough in a GUI browser — this pass drove the container stack through the API and the server-rendered HTML (the login page renders its email and password fields, and the built client bundle carries `http://localhost:3000/api/v1`), but it did not drive the rendered DOM the way the earlier phase passes did. The stack was run on this machine's Docker Desktop, which also has Node and PostgreSQL installed, so NFR-5's exact "Docker-only machine" wording leans on the stack's self-containment — its own `db`, its own images, one command — rather than on a freshly imaged host.
>
> *Fares since these records:* the verification notes above quote the fares as they stood when each phase was checked, on a ৳300 base. The base is now ৳60 and multi-seat requests pay per seat (D44), so the same demo trips now price at Tk 105.60 (Nusrat), Tk 84.00 (Rafiq) and Tk 139.50 for Shirin's unpooled estimate.
>
> *Security review after Phase 2:* Phases 0–2 were audited once Phase 2 had merged. Three findings were accepted and fixed — the API would start under `NODE_ENV=production` using this repository's placeholder `JWT_SECRET` (D24), the passenger-only role guard had been written but never applied to any endpoint, and two simultaneous cancellations could both succeed and leave duplicate rows in the status history (D25). Each was reproduced against the running system before and after the fix; the cancellation defect was confirmed by firing eight concurrent requests and then by reverting the fix and watching it fail. A global error envelope and rate limiting were considered and deliberately left to Phase 7, and an open-ride cap plus ride-list pagination were deferred because they need a product decision the PRD does not contain. See `AI_USAGE.md`. Both deferred items landed in Phase 7 (D33–D35).

### Phase 1, for the record

> *How Phase 1 was verified:* both apps build and lint clean; the session cookie flow is exercised end to end against a live API (login sets the cookie, `/auth/me` answers while it is held, logout revokes it, a bad `Authorization` header is refused); every route returns its expected status and the custom 404 renders inside the app shell; and the built client bundle is confirmed to call `/auth/login`, `/auth/me`, `/auth/logout`, and `/zones` with credentials. The interactive browser pass of the sign-up → sign-in → dashboard path was left to be recorded by hand, and was later completed as part of the Phase 2 browser run.

## Repository layout

| Path | Contents |
|---|---|
| `backend/` | NestJS + TypeScript REST API (`/api/v1`), TypeORM, Jest unit and e2e tests, migrations |
| `frontend/` | Next.js App Router web app with role-aware screens, Tailwind CSS + daisyUI |
| `docs/` | Architecture, decisions, ERD, scaling reasoning |
| `docs/source/` | The original challenge brief and SRS, kept as the inputs of record |
| `PRD_Dhaka_Tesla_Pool.md` | Product requirements: personas, journeys, traced user stories, business rules |
| `PROJECT_PLAN.md` | Phased delivery plan with requirement coverage and merge gates |
| `AI_USAGE.md` | Disclosed AI usage, including accepted and rejected suggestions |

## Prerequisites

- Node.js 22+ (developed on 24)
- PostgreSQL 14+ (developed on 18)
- Docker, only if you want to run the whole stack with containers

## Run it locally (without Docker)

```bash
# 1. database
createdb dhaka_tesla_pool

# 2. API  (http://localhost:3000/api/v1)
cd backend
cp .env.example .env          # fill in your database password
npm install
npm run migration:run
npm run start:dev

# 3. web app, second terminal  (http://localhost:3001)
cd frontend
cp .env.example .env          # points the browser at the API above
npm install
npm run dev
```

The web app runs on **3001** because the API owns 3000; `frontend/package.json` and
`WEB_PORT` in `docker-compose.yml` are the only two places that port is written
down (D20).

## Run it with Docker

```bash
cp .env.example .env          # fill in POSTGRES_PASSWORD and JWT_SECRET
# set SEED_DEMO_SCENARIO=true in .env to boot into the demo instead of an empty database
docker compose up --build
```

One command brings up the whole stack from nothing: PostgreSQL, a one-shot service that
applies migrations, a one-shot service that seeds the demo scenario, then the API and the
web app. API: `http://localhost:3000/api/v1` · Web: `http://localhost:3001`.

If host port 5432 is already taken — by a local PostgreSQL, say — set `DB_PORT=5433` in
`.env`. Only the host-side mapping moves; the API always reaches the database on 5432
inside the Compose network.

The seed is off unless `SEED_DEMO_SCENARIO=true`. When it is on it is safe to re-run — it
recognises the accounts it already created and exits without changing anything, so a second
`docker compose up` against a persisted volume is a no-op — and it refuses to run under
`NODE_ENV=production` without `--force`. The scenario, its credentials, and the same seed
run without Docker are below.

The API refuses to boot when `NODE_ENV=production` and `JWT_SECRET` is still the
`.env.example` placeholder or is shorter than 32 characters. Both of those values
are published in this repository, so neither can safely sign a real session
cookie (D24).

## Demo credentials

With `SEED_DEMO_SCENARIO=true`, the seed builds the brief's cast with one shared
password: **`DhakaDemo123`**.

| Role | Email | In the demo |
|---|---|---|
| Driver | `jashim@pool.test` | owns Bullet `DHAKA-TAXI-01`, 3 seats, online; a 4.5 average over two ratings |
| Passenger | `nusrat@pool.test` | a completed pooled trip at Tk 105.60, paid by TeslaPay, rated the driver 5 |
| Passenger | `rafiq@pool.test` | the second seat in that trip at Tk 84.00, paid in cash, rated 4 |
| Passenger | `shirin@pool.test` | waiting in a fresh open pool, 1 of 3 seats |

Every number above is produced by the real services — the fares are what the fare
engine computes (PRD §6.2), not constants written into the seed — and the open pool
is live, so a reviewer can join it, drive it through arrival, departure and
completion, and watch the discount recompute at `STARTED`. The seed runs as a
one-shot Compose service; to run it by hand after a local `npm run migration:run`:

```bash
cd backend
SEED_DEMO_SCENARIO=true npm run seed
```

## Deploy (Render + Vercel)

The API and its database run on Render, and the web app runs on Vercel. The browser only ever
talks to the Vercel host: Vercel proxies `/api/v1/*` to Render, so the session cookie
is first-party and sign-in works in every browser, Safari included (D43).

**1. API and database: Render.** In the Render dashboard choose **New → Blueprint** and
select this repository. `render.yaml` creates the Postgres database and the API, wires
`DATABASE_URL` from the database, and generates `JWT_SECRET`. When asked, set
`CORS_ORIGIN` to your Vercel URL. Every start runs migrations, then the seed, then the
server. Set `SEED_DEMO_SCENARIO=true` before the first deploy if you want the demo accounts
below on the live site. Note the service URL, e.g. `https://dhaka-tesla-pool-api.onrender.com`,
and check `https://<that>/api/v1/health`.

**2. Web app: Vercel.** Import the repository with **Root Directory = `frontend`**, and set
two environment variables for Production (both are read at build time, so redeploy
after changing either):

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_ENDPOINT` | `/api/v1` |
| `API_PROXY_TARGET` | the Render service URL from step 1, without `/api/v1` |

The free Render plan sleeps when idle, so the first request after a quiet spell can take
about a minute.

## Common commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start API and web app together |
| `npm run build` | Production build of both apps |
| `npm run lint` | Lint both apps |
| `npm test` | Backend unit tests |
| `npm run test:e2e` | Backend end-to-end tests (needs a reachable test database) |
| `npm run migration:run` | Apply pending migrations |
| `npm run seed` | Seed the demo scenario (needs `SEED_DEMO_SCENARIO=true`) |

## Documentation

- Product requirements — [`PRD_Dhaka_Tesla_Pool.md`](PRD_Dhaka_Tesla_Pool.md)
- Delivery plan — [`PROJECT_PLAN.md`](PROJECT_PLAN.md)
- Architecture — [`docs/architecture.md`](docs/architecture.md)
- Decisions and trade-offs — [`docs/decisions.md`](docs/decisions.md)
- AI usage disclosure — [`AI_USAGE.md`](AI_USAGE.md)
- Design source, applied to every route — [`frontend/dhaka-tesla-pool-frontend-spec.md`](frontend/dhaka-tesla-pool-frontend-spec.md)

## The Kinetic design system

Every route the app serves is built from one daisyUI theme, declared once in
`frontend/app/globals.css`:

| Token | Value | Used for |
|---|---|---|
| `--color-primary` | mint `oklch(0.775 0.155 167)` | the single accent: primary actions, live state |
| `--color-base-content` | ink `oklch(0.218 0.035 165)` | body text |
| `--color-base-200` | paper `oklch(0.982 0.004 160)` | the canvas |
| `--color-secondary` | forest `oklch(0.341 0.071 157)` | links, eyebrows |
| `--radius-box` | 26px | every panel and field |
| `--depth` / `--noise` | 0 / 0 | glass without daisyUI's default bevel |

Because the design is a theme rather than per-screen overrides, every existing
daisyUI primitive — `btn`, `badge`, `input`, `select`, `toggle`, `alert`, `navbar` —
restyles itself, and no screen carries a hard-coded colour.

Four rules are load-bearing and are enforced by tests rather than by convention:

- **`@plugin "daisyui" { themes: false; }`.** daisyUI treats a custom theme as
  additive, so without this the built CSS also carries `corporate` and `violet` and
  the app is one typo away from a stock palette.
- **The theme is light-only.** The brief's `theme-controller` dark variant shipped
  as invalid CSS and produced no rules; it was removed rather than repaired. There
  is no dark mode — see D31.
- **Panels have exactly one recipe** — 26px radius, `border-ink/6`, white,
  `0 20px 48px` — and it lives in `frontend/components/ui/panel.tsx` alongside
  `Eyebrow`, `PrimaryAction`, `StatusPill` and `Skeleton`. A panel inside a panel is
  a defect: internal areas are unframed rows and dividers.
- **Status colour is not re-invented per screen.** `StatusPill` consumes
  `statusBadgeClass` from `frontend/lib/format.ts`, so the dashboard, the rides list
  and the ride detail cannot disagree about what `REQUESTED` looks like.

The global navbar and footer are withheld on `/dashboard`, `/login` and `/register`
by a route-aware `Chrome` wrapper, so a screen that owns its whole viewport does not
have to hide a shell it does not own.

Figtree and Outfit are committed as variable `.woff2` files under
`frontend/public/fonts/` and loaded with `next/font/local`, so a build never
depends on reaching Google Fonts.

Verified by a real browser against the running API across all nine routes: 227
checks pass, covering theme selection, the absence of any stock daisyUI hue, the
display face on every `h1`, the 26px radius, chrome presence per route, horizontal
overflow at 1280/900/390px, and no console errors other than the deliberate
signed-out `401` from `/auth/me`. Behavioural flows are driven end to end — quote →
request → cancel on the rides screens, and register → toggle → feed on the driver's
Tesla page — asserting the fare on screen against what the API returned.

## The passenger dashboard

`/dashboard` for a passenger is a rebuild from the design specification above, and
every figure on it comes from the API:

| On screen | Comes from |
|---|---|
| The eight pickup and drop-off locations | `GET /zones` |
| The fare | `POST /rides/quote` — never calculated in the browser |
| The TeslaPay balance and the greeting | the session (`GET /auth/me`) |
| The progress track and last ride | `GET /rides` |
| Requesting a ride | `POST /rides`, then a redirect to `/rides/{id}` |

The route-intelligence map is the one illustrative part: this product has no
geospatial data, no driver locations and no telemetry, so the grid, radar sweep and
vehicles are CSS and SVG, and the panel says "illustrative, not live tracking" on
its face. Driver, ETA, fleet-count and charge figures read as unavailable because
`Ride` carries no driver until Phase 4 assigns one — see
[`docs/decisions.md`](docs/decisions.md) D29 and PRD §9.3 A6–A8.

Figtree and Outfit are committed as variable `.woff2` files under
`frontend/public/fonts/` and loaded with `next/font/local`, so a build never
depends on reaching Google Fonts.

Verified by a real browser against the running API: the rendered fare matches the
server's quote for the selected zones, both selectors are populated from
`GET /zones`, the navbar and footer are withheld on this route, the rail is 88px
above 700px and absent below it, there is no horizontal overflow at 1280, 900 or
390, and requesting a ride lands on the created ride's page.

## The profile and the driver's screens

Both roles own one `/profile`, and a driver's requests, history and profile all render
inside the same 88px navigation rail (`AppShell`); `Chrome` withholds the global navbar
and footer on `/dashboard`, `/tesla`, `/trips` and `/profile` so the rail is the only
navigation on those routes.

| On screen | Comes from |
|---|---|
| Your name, email, mobile and address | the session (`GET /auth/me`), written by `POST /auth/profile` |
| Changing your password | `POST /auth/password`, which re-checks the current one |
| Your Tesla and availability | `GET /tesla/me` |
| Open requests you can serve | `GET /tesla/requests` |
| Your completed trips | `GET /tesla/trips` — newest first |
| Your rating average | `GET /tesla/rating` |
| Dropping a passenger before the trip starts | `POST /tesla/pool/members/:membershipId/cancel` |

Mobile number and address are optional and profile-only: sign-up still collects only
name, email, password and role, and a blank field clears the value (it is sent as
`null`). A trip row shows the vehicle, the people aboard and **the pool total** — the
same figure the manifest shows. It is deliberately not labelled earnings: settlement
only ever debits the passenger, so the driver's wallet is never credited (see
[`docs/decisions.md`](docs/decisions.md) D38 and D39).

A driver who cannot take a passenger they accepted can drop just that seat from the
manifest — a two-step **Cancel** on the passenger's own row. Their ride returns to the
pool for another Tesla to pick up, the seat returns with it, and the ride is matchable
again; everyone else on the trip still travels. Dropping the last passenger closes the
pool, and once the trip has started the control is not offered because the server
refuses it. This is PRD §5.2 **E4**: the ride comes back as `REQUESTED` rather than
`CANCELLED`, so it can be re-matched rather than ended, and the passenger's status
timeline carries the server's own sentence explaining why (see
[`docs/decisions.md`](docs/decisions.md) D42).

## One open request, and topping up TeslaPay

A passenger may hold **one open ride request at a time**. The dashboard's request
button is disabled while a ride is open and says why; once the ride is completed or
cancelled, requesting again works as before. The rule is enforced on the server:
`POST /rides` answers `409 You already have a ride in progress. Complete or cancel it
before requesting another.` while a non-terminal ride exists, and a partial unique
index (`uq_ride_requests_one_open_per_passenger`) makes it true even when two requests
arrive together (see [`docs/decisions.md`](docs/decisions.md) D40).

TeslaPay is a simulated wallet with no gateway behind it. A passenger can add money
from the dashboard's **Add money** panel or the wallet card on `/profile`: pick a preset
(Tk 500 / 1,000 / 2,000) or type an amount, and the balance the session reports rises by
exactly that much. Amounts are whole Taka, and a driver is not offered the control
because the route is passenger-only (see [`docs/decisions.md`](docs/decisions.md) D41).

| On screen | Comes from |
|---|---|
| A blocked second request | `POST /rides` answering `409`, plus the dashboard's own `GET /rides` |
| Adding money to TeslaPay | `POST /wallet/top-up`, then the session is re-read from `GET /auth/me` |

## Coding standards

Every file written in this repository follows the course standards, which are the
source of truth for structure, naming, and style:

- [`backend/rules.md`](backend/rules.md) — NestJS 3-tier layering, module and DTO layout, TypeORM entities, guards, JWT, bcrypt, exceptions.
- [`frontend/rules.md`](frontend/rules.md) — Next.js App Router with no `src/` directory, axios as the only HTTP client, Zod-only form validation, Tailwind CSS + daisyUI, httpOnly cookie authentication.

Where this codebase departs from those standards, the departure and its reason are
written down in [`docs/decisions.md`](docs/decisions.md) as D16–D21: UUID primary
keys (D16), migrations instead of `synchronize` (D17), no `express-session` (D18),
Tailwind 4's CSS-first config (D19), the web app on 3001 (D20), and identity owned
by the auth module (D21). Deviations are decisions, not accidents.

Demo credentials are documented under [Demo credentials](#demo-credentials); screenshots, the API overview, the deployment link, and the demonstration video are added as the remaining phases land, and the README checklist in the brief §7.5 is satisfied before `release/v1.0.0` is cut.