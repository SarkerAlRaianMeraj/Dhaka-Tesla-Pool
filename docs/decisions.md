# Decisions — Dhaka Tesla Pool

**Status:** Phases 0–8 complete. Each decision records what was chosen, the realistic alternative, why the choice fits a ride-pooling MVP, and what would make us change it. Product-level versions of these rules live in `PRD_Dhaka_Tesla_Pool.md` §6.

The course standards (`backend/rules.md`, `frontend/rules.md`) are the source of truth for day-to-day structure and style. D16–D21 record every place this codebase deliberately departs from them; the README points here rather than restating them, so the list cannot drift.

| # | Decision | Status |
|---|---|---|
| D1 | Geography is a predefined Dhaka zone list, not a routing API | settled (PRD §6.1) |
| D2 | Matching = same pickup zone + intersecting destination corridors | settled (PRD §6.1) |
| D3 | Fare = base + distance − 20% distance-charge discount, integer poysha | settled (PRD §6.2) |
| D4 | Fares recomputed once at `STARTED`, when occupancy is final | settled (PRD §6.2) |
| D5 | Seat claim is a locked transaction with a database-level capacity check | settled (PRD §6.3) |
| D6 | Polling for live status instead of WebSockets | settled (PRD §9.3 A3) |
| D7 | Passengers may join a matchable pool without per-join driver approval | settled (PRD §9.3 A2) |
| D8 | Stack: NestJS 11 + Next.js 16 + PostgreSQL + TypeORM | settled (Phase 1) |
| D9 | `zones` table added beyond the SRS entity list | settled, applied in Phase 1 |
| D10 | `pools.seat_capacity` denormalised to make the capacity check a real constraint | to expand in Phase 4 |
| D11 | TeslaPay balance stored on `users` rather than a separate wallets table | to expand in Phase 6 |
| D12 | One active pool per Tesla, enforced by a partial unique index | settled, applied in Phase 4 |
| D13 | Fixed lock order and a transaction-manager rule for seat claims | settled, applied in Phase 4 |
| D14 | bcrypt via `bcryptjs` instead of the native binding | settled, applied in Phase 1 |
| D15 | JWT delivered as an httpOnly cookie, Bearer header kept as a fallback | settled, applied in Phase 1 |
| D16 | UUID primary keys instead of incrementing integers | settled, applied in Phase 1 |
| D17 | Migrations instead of `synchronize: true` | settled, applied in Phase 0 |
| D18 | No `express-session`; the JWT cookie is the session | settled, applied in Phase 1 |
| D19 | Tailwind 4 CSS-first configuration, no `tailwind.config.ts` | settled, applied in Phase 1 |
| D20 | The web app runs on port 3001, not the standard 3000 | settled, applied in Phase 1 |
| D21 | Identity is owned by the auth module, so `src/user/` holds only the entity | settled, applied in Phase 1 |
| D22 | Ride zones are UUID foreign keys, not code strings | settled, applied in Phase 2 |
| D23 | The sharing discount floors to whole poysha | settled, applied in Phase 2 |

## Why the obvious alternatives were rejected

### D5 — Seat capacity
- **Redis seat counter:** faster, but capacity would live outside the transactional database, and a cache eviction during the race would silently overbook. Rejected: the guarantee must survive the cache being wrong (NFR-2).
- **Optimistic retry loop:** correct only if the retry loop is bounded and re-reads under a constraint; more code paths for the same guarantee. Rejected in favour of one pessimistic lock — one code path is easier to explain and to test.
- **Serialisable transaction:** also correct, but aborts under contention rather than waiting. Rejected for now; revisit if p99 latency becomes a problem.

### D6 — Live status
- **WebSockets:** the "right" answer for a production ride-hailing product, and the first thing to reach for in an interview. Rejected for the MVP because it adds a second transport, a reconnect strategy, and an infrastructure decision — none of which the brief asks for (NFR-7). Revisit when wait times make polling visibly janky.

### D8 — Framework versions
- NestJS, Express, Fastify, and plain Node were all candidates. NestJS wins on guard/pipe/module conventions that make authorization reviewable and consistent, which is what the "backend design" criterion actually rewards. Versions are pinned to a stable major rather than the newest release; a stable, documented API beats a fresh major for a submission that must run reproducibly on an evaluator's machine.

### D9 — A `zones` reference table, beyond the SRS entity list
The SRS entity list has no geography, but FR-M1 requires matching by pickup zone and destination corridor, and the fare rule is defined over zone distance. Both are impossible without somewhere to put the eight Dhaka zones.

- **Chosen:** `zones` with a coordinate grid (`x_km`, `y_km`), a `corridors` table, and a `zone_corridors` join table. Manhattan distance on the grid is the fare input; corridor intersection is half the matching rule.
- **Alternative considered:** deriving geography from coordinates embedded in each ride request. Rejected — the zones would drift out of agreement between requests, "Banani" would stop being the same place, and the fare would stop being verifiable by hand (FR-F1).
- **Cost:** zone data is now schema the application depends on, so it is seeded by migration rather than left empty. Real road routing stays out of scope either way (assumption A5).

### D12 — One active pool per Tesla
Seat assignment locks a pool row and checks capacity against it. That guarantee is only as good as the assumption that a Tesla has exactly one active pool. If the pool row were created lazily on first acceptance, two concurrent accepts could each create a pool, leaving Bullet with 2 + 1 seats instead of 3 — capacity respected, but the product broken: two pools for one vehicle, and the demo story of a single shared Tesla impossible to reproduce.

- **Fix:** a partial unique index, `UNIQUE (tesla_id) WHERE status IN ('FORMING','ACTIVE')`. The database then guarantees the invariant; a losing insert fails and the claim retries against the existing pool.
- **Alternative considered:** creating the pool at acceptance of the first request inside the same locked transaction. Still racy, because two transactions can both observe "no active pool" before either inserts.
- **Cost:** a completed pool must leave the index range before a new one can open, so pool status transitions have to be written carefully. This is acceptable: the trip is over before a new pool starts.

### D13 — Fixed lock order, and every claim read inside the transaction
A row lock protects only the rows it is taken on, inside the transaction that took it. Two ways to quietly break D5: reading the pool through the default entity manager instead of the transaction manager (the read is served outside the transaction, so it can be stale), and taking locks in a different order in two code paths (classic deadlock, which the database resolves by aborting one transaction — turning a capacity guarantee into a user-visible error).

- **Fix, both parts:** seat claims go through a single function; every read and write in it uses the transaction manager; and locks are always acquired **pool row first, then ride request** — one global order, so no cycle can form.
- **Alternative considered:** `SERIALIZABLE` isolation for the claim transaction, letting the database abort conflicts instead of waiting. Correct, but it converts contention into failed requests that must be retried. Revisit if p99 latency under load becomes a problem.

### D14 — Password hashing: bcrypt, in the pure-JavaScript build
`backend/rules.md` specifies bcrypt. `bcryptjs` implements the same algorithm in JavaScript rather than as a native addon, because the submission has to build and run on a machine with nothing but Node installed — a native `bcrypt` needs a compiler toolchain and a rebuild after every Node upgrade. The hashes are identical in format and strength; only the implementation differs.

- **Cost:** `bcryptjs` is roughly 30-40% slower than the native binding at 10 rounds. That is irrelevant at MVP traffic and irrelevant to correctness.
- **Note:** bcrypt reads at most 72 bytes of a password, so the DTO caps the length at 72 characters. Silently ignoring the rest would make two different long passwords interchangeable.

### D15 — The JWT is an httpOnly cookie, with `Authorization: Bearer` kept as a fallback
An earlier draft kept the token in `localStorage` and accepted the XSS exposure. `frontend/rules.md` requires an httpOnly cookie that client JavaScript never reads, and it is also the better design: a token that script cannot read cannot be exfiltrated by a script injection bug. The login response therefore carries no token at all — only the user and the lifetime — and the browser holds it in `access_token` (`httpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`).

- **CSRF:** `SameSite=Lax` already blocks the browser from attaching this cookie to a cross-site `POST`, and the API only accepts JSON bodies with an explicit content type, so no separate CSRF token is needed for this MVP. Documented rather than assumed.
- **CORS:** the browser will only store and send the cookie if the response carries `Access-Control-Allow-Credentials`, so the client sets `withCredentials: true` and the API keeps an explicit origin list. `origin: true` was rejected because it reflects any origin *and* pairs it with credentials.
- **Scripts keep working:** the guard accepts `Authorization: Bearer <token>` when no cookie is present, so `curl`, Postman, and the demonstration scripts work without a cookie jar. When both are present the cookie wins.
- **Cost:** SSR cannot call authenticated endpoints, because the browser's cookie is not available to the Next.js server. Authenticated pages are therefore client-rendered, which also matches the rendering-strategy table in `frontend/rules.md` (dashboards are CSR).

## Departures from the course standards

Each of these contradicts a specific line in `backend/rules.md` or `frontend/rules.md`. They are decisions, not accidents: the standard is followed everywhere it does not conflict with a requirement of this brief.

### D16 — UUID primary keys instead of incrementing integers
`backend/rules.md:131` shows a bare `@PrimaryGeneratedColumn()`, which in PostgreSQL means an auto-incrementing integer. Every entity here uses `@PrimaryGeneratedColumn('uuid')`.

- **Why:** a pooled ride exposes its identifiers to two strangers and appears in URLs, logs, and audit records. Sequential integers let anyone who registers after Nusrat infer how many accounts exist, and let someone enumerate a ride by counting up. UUIDs remove that inference for free.
- **Cost:** 16 bytes instead of 4, no clustered insert locality, and indices grow faster. Irrelevant at MVP volume; it becomes a real consideration only past the scale the reasoning in Phase 10 addresses.
- **Alternative considered:** integer keys with an opaque public id per ride. Rejected — two identifiers for one row is more state to keep consistent than one identifier that is safe to expose.

### D17 — Migrations instead of `synchronize: true`
`backend/rules.md:436` sets `synchronize: true` in the TypeORM connection options. This project runs versioned migrations from `backend/src/database/migrations/` and never enables it.

- **Why:** `synchronize` derives the schema from the entity classes at boot. That means a half-finished refactor silently changes production data, there is no record of what the schema was at any past commit, and rolling back is impossible. The brief (§6, §12) requires a reproducible install from migrations, and asks for a seed that reviewers can run — neither is reproducible if the database rebuilds itself from whatever the current entities happen to say.
- **Cost:** every schema change needs a migration written by hand, and an entity change that forgets its migration is a runtime error rather than a silent fix.
- **Alternative considered:** `synchronize` in development and migrations in production. Rejected — the two would drift, and the environment where a bug appears would never be the environment where it was found.

### D18 — No `express-session`; the JWT cookie is the session
`backend/rules.md:332` sets up `express-session` with a cookie. This project stores nothing in a server-side session store; the signed JWT *is* the session, delivered in the httpOnly cookie described in D15.

- **Why:** a server-side session needs somewhere to keep sessions. That is either a shared store — which breaks the moment the API is run as more than one instance — or an in-process `MemoryStore`, which silently drops every session on restart and is explicitly not for production. The brief's NFR-5 asks for a stack reproducible with `docker compose up` on a machine that only has Docker, and adding a session store is exactly the kind of "advanced technology" the brief rules out (NFR-7).
- **Cost:** the token cannot be revoked before it expires. Logout clears the cookie client-side and server-side, but a stolen token stays valid until its lifetime ends. The mitigation is a short expiry plus D15's rule that the client cannot read the token to begin with.
- **Alternative considered:** `express-session` plus a database-backed store. Correct for a conventional app, and the wrong shape for an MVP whose entire state model already lives in PostgreSQL.

### D19 — Tailwind 4 CSS-first configuration, no `tailwind.config.ts`
`frontend/rules.md:47` lists `tailwind.config.ts` with `plugins: [require("daisyui")]` (lines 284–290). This project has no Tailwind config file at all: `frontend/app/globals.css` contains `@import "tailwindcss"` and `@plugin "daisyui"`.

- **Why:** Tailwind 4 moved configuration into CSS. A `tailwind.config.ts` would need the `@config` directive to be loaded at all, so keeping one would mean writing the file in a compatibility mode that the installed major version no longer recommends. The dependency is already declared in `package.json` either way.
- **Cost:** a reader expecting the familiar config file has to look in `globals.css` instead. The theme choice is now a `@plugin "daisyui" { themes: … }` block rather than a `daisyui.themes` array.

### D20 — The web app runs on port 3001, not the standard 3000
`frontend/rules.md:21-22` runs the web app on `localhost:3000` and suggests changing the port in `package.json`. This project runs the API on 3000 (it is a `/api/v1` service the standard assumes already exists) and the web app on 3001, set in `frontend/package.json` and mapped by `WEB_PORT` in `docker-compose.yml`.

- **Why:** two processes cannot both bind 3000 on a development machine. Moving the API instead would break the standard's own assumption that the NestJS backend is the thing already on 3000.
- **Cost:** the URLs in the README and in the demo video differ from the standard's. The variable is declared in one place per app, so changing it back is a one-line edit.

### D21 — Identity is owned by the auth module, so `src/user/` holds only the entity
`backend/rules.md:32` shows each module folder holding a module, controller, service, entity, and `dto/` files. `backend/src/user/` contains only `user.entity.ts`, because registration, login, and profile are all auth endpoints (US-P1) and live in `backend/src/auth/`.

- **Why:** creating a `UserController` and `UserService` with no endpoints of their own would be scaffolding written to satisfy a folder shape rather than to serve a requirement. `auth.service.ts` is where a user is actually created and read.
- **Cost:** a reader looking for user endpoints under `src/user/` will not find them; the answer is one hop away in `src/auth/`, which `auth.module.ts` imports by entity path.
- **Alternative considered:** a real `user` module owning `GET /users/me`. Rejected for now — it would split identity across two modules for one endpoint, and Phase 6 (TeslaPay balance, rating history) is the point at which a user module earns its existence.

### D22 — Ride zones are UUID foreign keys, not code strings
The SRS conceptual model shows `RIDE_REQUEST.pickupZone` and `destinationZone` as strings. The schema stores two `uuid` columns with foreign keys to `zones`.

- **Why:** FR-DB1 requires proper relationships, constraints, and indexes throughout, and a string column cannot enforce that a zone exists. The SRS itself notes the physical schema is an implementation deliverable rather than something it fixes. Foreign keys also make "Banani" a single row that cannot drift in spelling between two requests.
- **Cost:** every read of a ride needs the zone relation loaded, or a join. The alternative — a denormalised copy of the zone name for display — would reintroduce the drift this avoids.
- **Note:** the API still *accepts* zone codes, because that is what a client has; the service resolves a code to a row and the request stores the row's id.

### D23 — The sharing discount floors to whole poysha
The 20% discount is `distanceCharge / 5`. When the distance charge is not divisible by 5, the PRD does not say which way to round, and the two obvious answers genuinely disagree: for a charge of 3 poysha, `Math.floor` gives 0 and `Math.round` gives 1.

- **Chosen:** `Math.floor`. The discount is something taken *off* a passenger's fare, so rounding it down never overcharges, and the result stays exactly reproducible by hand — which is the property FR-F1 and NFR-6 actually ask for.
- **Alternative considered:** `Math.round`, which is marginally more generous on average. Rejected because "we round in the passenger's favour here" is a sentence nobody should have to defend in a viva.
- **Scope of the edge case:** for the published one-decimal zone grid every charge is a multiple of 100 and therefore divisible by 5, so this never actually triggers today. It is specified now so that changing a zone's coordinates later cannot silently change the rounding behaviour.

### D24 — Production refuses the published JWT secret instead of trusting the operator
`backend/src/config/env.validation.ts` gives `JWT_SECRET` a built-in default so a fresh clone boots with no configuration. That default is a literal in this repository, so a deployment started with the variable unset would sign and verify every session with a key any reader already has, and could mint a valid `access_token` cookie for an arbitrary user id. The default is also long enough to satisfy a minimum-length rule, which is why length alone would never have caught it.

- **Chosen:** the default remains available to development and test, and is refused **by identity** when `NODE_ENV=production`, together with the `.env.example` placeholder and any secret shorter than 32 characters. `main.ts` logs a warning whenever the built-in secret is in use.
- **Why keep a default at all:** removing it would make the API refuse to boot on a fresh clone, converting a security control into an onboarding tax. The exposure is specific to production, so the rule is specific to production.
- **Why identity and not just length:** both published values are longer than 32 characters, so a minimum-length check waves them straight through. Only comparing against the known values distinguishes a placeholder from a real secret.
- **Cost:** the two published strings must be kept in step between `env.validation.ts` and `.env.example`. A renamed default silently stops being refused.
- **Note on Compose:** `docker-compose.yml` already uses `${JWT_SECRET:?...}`, but that form refuses only an *absent* value, so it happily accepts a copied-but-unedited `.env.example`. The application-level check is the one that actually holds. Compose also defaults `NODE_ENV` to `development`, so a container only exercises this rule once the operator sets `NODE_ENV=production` — deliberate, because the production cookie sets `Secure` and would not be stored over the plain-HTTP local setup.

### D25 — A single-entity state transition is a compare-and-set, not a checked write
`RideService.cancel()` used to read a ride's status, confirm it was cancellable, and then write `CANCELLED` inside a transaction that re-checked nothing. Two simultaneous requests both observed `REQUESTED` and both committed, leaving two `REQUESTED -> CANCELLED` rows in the trail NFR-3 exists to make trustworthy.

- **Chosen:** the expected status moves into the `WHERE` clause — `UPDATE ... WHERE id = ? AND status = <the status just validated>` — and `affected !== 1` means another writer won. The winner alone appends history; the loser re-reads so it can name the real current status instead of a stale reason.
- **Why no pessimistic lock is needed:** Postgres takes a row lock for the second `UPDATE` and re-evaluates the predicate against the committed row at READ COMMITTED, so the loser updates nothing. The database arbitrates the race; application timing does not.
- **Why this is not in tension with the pessimistic lock accepted for pool capacity (`AI_USAGE.md`):** seat claims contend for one shared occupancy counter, so several claimants genuinely serialise on a single row and a lock is the honest expression of that. A cancel touches one entity's own status, which nobody else is incrementing, so a conditional update says exactly what is true without serialising anything. Two mechanisms for two different problems, not a contradiction and not drift.
- **Cost:** the contended path costs one extra read, and both cancellation messages now come from a single helper so the fast path and the race path cannot describe the same refusal differently.
- **This is the template for Phase 4.** Whatever claims the last seat should likewise decide inside the statement that writes, not in a check that precedes it. The defect here was a corrupted audit trail, which is why it was demonstrated with eight concurrent requests against the live database rather than assumed from reading the code — and why Phase 9 formalises it as a test.

### D26 — Driver setup gets its own `/tesla` route, with availability on the Tesla row
`US-D2` ("I own exactly one Tesla with a fixed capacity") has no screen ID in `PRD_Dhaka_Tesla_Pool.md` §5.4; the screen table runs from D1 (sign in) straight to D2 (availability toggle and Tesla summary). So where registration lives is a judgement call, and it was decided rather than looked up.

- **Chosen:** a dedicated `/tesla` route. Its empty state is the registration form; once a Tesla exists the same route becomes the summary plus the online/offline toggle, which is exactly what screen D2 describes. The driver's dashboard card links to it, mirroring the passenger card that links to `/rides/request`.
- **Why not inline on the dashboard:** that card already exists and already says "arrives in phase 3" (`frontend/app/dashboard/page.tsx:116`), so the home for it is uncontroversial. But the dashboard also renders the zone list and the TeslaPay panel, and `PRD` §5.6 requires every screen to define its loading, error, and empty states — a form competing with unrelated content gives those states nowhere to live.
- **Why not a sign-up step:** it would delay every new driver on the path to the feed, change the sign-up click-through that Phase 1 already verified, and walk a returning driver through a step they do not need.
- **Availability is a status column on `teslas`,** not a separate table or a `driver` column. One driver owns exactly one Tesla, so the state has exactly one home, and error E2 ("driver goes offline with an assigned passenger") is a *guard* on that column rather than new state: the assignment survives, the ride stays `ACCEPTED`, and the passenger is told the driver is reconnecting.

### D27 — The matching rule is pairwise, so Phase 3 ships the predicate and an unfiltered feed
`PRD` §6.1 defines compatibility between two *requests*: "two requests may share one Tesla if and only if their pickup zones are identical AND their destination corridors overlap". A Tesla has a plate and a capacity and nothing else — no pickup zone. So with no active pool there is no anchor for a single request to be "compatible with", while `US-D3` still requires that non-matching requests be absent from the feed.

- **Chosen:** Phase 3 delivers `canShare()` as a pure function, verified against the three worked examples in §6.1, and the driver feed lists `REQUESTED` rides. Pairwise exclusion is demonstrated in Phase 4, where an accepted request gives the comparison something to compare against.
- **Why not invent an anchor now:** giving the Tesla a pickup zone at registration would contradict `US-D2`, which says registration provides plate and capacity. Seeding a second Tesla purely to watch a request disappear would add a driver arrangement the PRD's cast does not contain, to demonstrate something that becomes real for free one phase later.
- **Why the predicate is written in Phase 3 even though the feed cannot use it yet:** corridor overlap is the one rule in the project with a genuinely counter-intuitive case. Mohakhali belongs to *both* `banani_gulshan` and `dhanmondi_farmgate`, and that single fact is the only reason Nusrat, Rafiq, and Shirin can share Bullet. An implementation that treats a destination as having one corridor is wrong in a way that stays invisible until Phase 4 tries to pool three real riders.
- **Note:** a destination zone's corridor set is the input, not a single corridor. The rule is "exists a corridor containing destination A and a corridor containing destination B that share at least one zone".

### D28 - Three framework defaults that silently broke Phase 3, and what they now cost
Phase 3 hit three failures that all *looked* like application bugs and were none of them. Each was found by running the system, not by reading it, and each is now recorded because the fix is a small local habit rather than an obvious global setting.

- **`@UseGuards` on a controller does not make its guard's dependencies resolvable.** `TeslaController` guards every route with `DriverGuard`, which needs `JwtService` from `AuthCoreModule`. `DriverGuard` was passed as a class reference, so Nest tried to instantiate it in `TeslaModule`'s context and could not find `JwtService`; the app refused to boot. Importing `AuthCoreModule` into `TeslaModule` fixed it. **Cost:** any future feature module that guards its own controller must import `AuthCoreModule` too. Centralising guard dependencies is tempting, but it would change how Phase 1 and 2 are wired for no gain now.
- **The global `ValidationPipe` does not skip missing properties.** It is created in `main.ts` without `skipMissingProperties`, so `@IsInt() @Min(1) capacity?: number` rejects a request that simply omits `capacity` — the intended "use the default" case. `@ValidateIf((dto) => dto.capacity !== undefined)` on the property fixes it. **Cost:** every optional validated DTO field in the project needs `@ValidateIf`. Flipping `skipMissingProperties` globally would be the alternative, but that would silently change the meaning of every other optional field, so it was rejected.
- **A `null` return from a Nest handler is a zero-length body, not `null`.** `GET /tesla/me` returning `null` for "no Tesla registered" produced an empty 200. That is not merely untidy: the client received `undefined`, and the page then rendered a Tesla summary with `undefined` seats for a driver who had registered nothing. The handler now returns `{ tesla: ... }` and the client reads `response.data?.tesla ?? null`, so "absent" is an explicit, typed value rather than a missing one. **Cost:** read endpoints that can legitimately return nothing should wrap the result. This is recorded here rather than in Phase 7's error-envelope work because it is a *success*-path shape, not an error.

### D29 - The passenger dashboard was rebuilt from a design brief, and every fabricated number in it was refused
A 985-line design specification (`frontend/dhaka-tesla-pool-frontend-spec.md`) described a passenger home screen: an 88px floating rail, a booking panel, a route-intelligence map with a radar sweep, a four-stage progress track, and a last-ride strip. It was precise about CSS and silent about provenance. Its copy described a screen full of numbers that no part of this system produces: a named driver, a four-minute ETA, "4 Teslas nearby", "92% charge", a `৳54` fare, and an explicit "simulated live fleet activity" caption over an SVG map.

- **Chosen:** build the screen, keep every element that has a data source, and refuse the ones that do not. Real: the eight zones from `GET /zones`, the fare from `POST /rides/quote`, the TeslaPay balance from the session, the trip status from `GET /rides`, the two zone names on the map markers. Refused: the driver, the ETA, the fleet count, the charge level. The map is drawn in CSS and SVG and says so in its own copy.
- **Why the brief's fare formula was dropped rather than ported.** The spec carried a browser-side fare formula. Porting it would create a second implementation of `fare.ts` in another language, and the two would eventually disagree by one paisa - with the browser's copy being the one on screen and therefore believed. The dashboard shows what `POST /rides/quote` last answered and nothing else, so the number displayed is by construction the number charged.
- **Why "no driver assigned yet" rather than an empty avatar.** `Ride` has no driver field until an assignment exists, and nothing assigns one until Phase 4. Rendering a name, a plate or a star rating would be inventing a person on a screen reached by signing in. The progress track maps `RideStatus` to four stages, so with only `REQUESTED` reachable the first stage completes and the rest stay pending - the track cannot claim progress the server has not made.
- **Why the design system is honoured literally.** The OKLCH tokens, the radii, the shadows and the six keyframes are `@theme` values in `globals.css`, so a component asks for `bg-mint` rather than restating a colour. Fidelity is cheap here and expensive to retrofit; the numbers that were *invented* were the expensive part.
- **Fonts are committed, not fetched.** Figtree and Outfit are variable `.woff2` files in `public/fonts/` loaded through `next/font/local`. `next/font/google` would have made every build depend on reaching Google; the local loader also emits an automatic fallback face, which is what keeps the swap from shifting layout.
- **Wallet and Profile are absent from the rail.** The spec marked them visual-only. There is no `/wallet` or `/profile` route, and a nav item that navigates nowhere is a defect in a working product, not a placeholder. Wallet top-ups are Phase 6 and can arrive with something behind them.
- **The rail is 88px wide above 700px and gone below it,** and the global navbar and footer are withheld on `/dashboard` by a route-aware `Chrome` wrapper in the root layout, so the dashboard does not have to hide a shell it does not own. The driver branch of `/dashboard` keeps the plain page it had.
- **Cost:** the brief and the screen can now drift, and nothing detects that automatically. The spec is committed as the design source so a reviewer can diff intent against implementation, but there is no visual-regression test; that is Phase 7's job if it is wanted.

### D30 - The booking form derives its default route instead of writing it from an effect
The dashboard opens on Banani -> Gulshan, so something has to choose those two zones once `GET /zones` returns. The first implementation stored the choice in state and set it from an effect, which React 19's `react-hooks/set-state-in-effect` rule correctly refused: writing state synchronously in an effect body causes a second render pass, and the rule exists because that pattern is where stale-state bugs live.

- **Chosen:** the selected codes are *overrides*, not the selection. `useRideBooking` holds two empty strings and derives the effective pickup and destination from the zone list with `useMemo`; an override wins only once the passenger chooses. The derived pair is what the selectors display, what the quote is keyed on, and what the request posts.
- **Why this is better than the effect even setting aside the lint rule:** if the zone list ever changes, the defaults are recomputed instead of persisting a code that may no longer exist. The earlier version guarded with `if (pickup)` and would have kept a stale code indefinitely.
- **Cost:** reading the hook's return now means reading the derived value, not the state, so `pickupZoneCode` is deliberately not the setter's twin. Renaming the setters to `setPickupOverride` is what keeps that legible.

### D31 - The design became a daisyUI theme, and `themes: false` because omitting it ships two themes you did not ask for
The Kinetic Glass Rails brief is written at the CSS layer: OKLCH tokens, three radii, one box-shadow recipe, six keyframes. The app is daisyUI 5.7.47 on Tailwind 4.3.3, whose CSS-first configuration means a theme is a `@plugin "daisyui/theme"` block. So the whole rollout became one decision: express the design as a daisyUI theme, and let every existing `btn`, `badge`, `input`, `alert` and `navbar` restyle itself, rather than restyling each screen's controls one at a time.

- **Chosen:** `@plugin "daisyui/theme" { name: "kinetic"; ... }` in `globals.css`, `data-theme="kinetic"` on `<html>`, and the OKLCH values mirrored into an `@theme static` block so components ask for `bg-mint` and `text-ink` instead of restating colours.
- **`themes: false` is load-bearing, and this is the whole reason D31 exists.** daisyUI treats a custom theme as *additive*. The first version declared `kinetic` and assumed that replaced the defaults; the built CSS carried `corporate` and `violet` alongside it, and the app was one `data-theme` typo away from a stock palette. `themes: false` disables the built-in set so kinetic is the only theme compiled. **Cost:** if a stock theme is ever wanted, it has to be named in that block deliberately.
- **The rollout is light-only by decision, not by accident.** A `business --prefersdark` variant was written to satisfy the brief's `theme-controller` toggle and shipped broken - the media block was invalid CSS, so it silently produced no rules. It was removed rather than repaired, and the dark toggle was removed with it. **Cost:** there is no dark mode and no system-preference path. Adding one later means a second theme block plus a stored user preference; it is not a flag flip, and pretending otherwise is how the broken variant happened.
- **`link-primary` is mint, and mint on paper is not readable.** The design maps its single accent to both `primary` and the link colour, but the accent on the paper canvas is roughly 1.4:1. Restyling the design was rejected as the more expensive change, so links use forest. **Cost:** two greens coexist, and `link-primary` remains a token that does not meet contrast - it is left truthful rather than quietly redefined.
- **The theme lives in two blocks that must agree.** daisyUI reads the `@plugin "daisyui/theme"` block and Tailwind emits the utilities from the `@theme` block; neither reads the other. Changing a colour means changing both. `@theme static` forces emission even when Tailwind's content scan finds no usage, which is what makes `text-ink` exist at all.
- **One `Panel`, and the old copies are still there.** `components/ui/panel.tsx` holds the 26px radius / `border-ink/6` / white / `0 20px 48px` recipe, plus `Eyebrow`, `PrimaryAction`, `StatusPill` and `Skeleton`. The dashboard's four components already had those four values written literally, and they were left that way. **Cost:** the recipe exists in two places until someone consolidates, which is a separate decision with its own regression surface.
- **`StatusPill` consumes `statusBadgeClass`,** so the status-to-colour mapping stays in `lib/format.ts` and the component only adds the pill shape. The dashboard, the rides list and the ride detail therefore cannot disagree about what `REQUESTED` looks like.
- **Two small defects the rollout fixed rather than inherited:** `<select>` was styled `input input-bordered`, which is not a daisyUI select and rendered with text-field metrics; and the global `FormError` was a boxed alert, where an error next to the field it belongs to is a second, competing announcement.
- **Cost:** the theme is verified by harness rather than by eye. The whole-app check compares the *computed* daisyUI token against the Tailwind utility rather than a literal, because the browser serialises OKLCH as `lab()` and a naive equality test fails against correct CSS. It also fails the build if any stock hue survives, so `themes: false` cannot silently regress.

### D32 - `MATCHED` is an answer that is re-derived, not a promise a ride owns
`MATCHED` means "an ONLINE Tesla with free capacity that can share this request exists *right now*", so it stops being true the moment the candidate set changes, and a passenger-facing status that was not rechecked would be lying. Three events change the candidate set while a ride is unassigned: a new request appears (its creation is where `MATCHED` is first decided), a driver goes online or offline, and a claim happens — accepting or joining both occupy seats, and the first accept anchors the pool's pickup zone, any of which can leave a formerly matchable ride with no Tesla that fits.

- **Chosen:** every event that moves the candidate set calls `MatchingService.reconcile()`, which rebuilds the candidate list from the fleet and re-derives each unassigned ride's desired state from what it read; only genuine flips write a history row, through the same compare-and-set template as D25, so a concurrent claim that moves the ride to `ACCEPTED` first wins and the matcher's update affects nothing. A `MATCHED` ride whose last candidate vanishes returns to `REQUESTED` — "waiting for a Tesla" — keeping the PRD P3 row's "driver offline" state distinguishable from a wait that can never end.
- **Why withdrawal is not part of the claim transaction:** the claim path stays one lock (D5, D13). A passenger who loses the last seat is told by E1 in the same request that robbed them; the loser's status is re-derived by the reconcile that follows. Putting withdrawal inside the accept/join transaction would make the system's one serial point do two jobs and give a seat race two failure modes instead of one. The guarantee the brief cares about is that nobody overbooks — that lives in the claim, and it is why only the claim carries the lock.
- **Alternative considered:** a periodic background sweep that withdraws stale `MATCHED` rows without coupling reconciliation to each event. Equivalent semantics, more machinery, and a wall-clock window where the status is demonstrably stale with nobody reasonably to blame. The inline call today also means the UI sees the two-step history written in the same request that caused it. The service's scale note keeps this as a recognised future option that would not change what the status *means*.
- **Cost:** `reconcile` is O(unassigned rides × online Teslas) per event, trivial for the brief's fleet; the note marks the volume where it becomes a background batch. A loser can observe a one-event-stale `MATCHED` only if nothing subsequently triggers a reconcile, and every event that could change the answer calls one.

### D33 — Every failure leaves in one envelope, and a 5xx says nothing
Nest answers an `HttpException` with `{ statusCode, message, error }`, a `ValidationPipe` failure with `message` as a *string array*, and an unhandled fault with a bare 500 whose body differs again — three shapes for one concept. A client that wants to show the message and quote a request id has to sniff which shape arrived, and reads `undefined` on exactly the 500 that is hardest to reproduce without an id.

- **Chosen:** `common/filters/all-exceptions.filter.ts` catches everything and wraps the response in one `ErrorEnvelope`: `statusCode`, a stable `code`, `message` (`string | string[]`), `method`, `path`, the `requestId`, and an ISO `timestamp`. The `code` is the exception's own when it attaches one, else a status→code map (`BAD_REQUEST`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `TOO_MANY_REQUESTS`, `INTERNAL_ERROR`, …).
- **Why `message` keeps its shape.** Business refusals (E1, E5, …) are single strings a screen shows verbatim, and the validation array is what `frontend/lib/apiClient.ts` already joins. Renaming or nesting it would force a frontend change for no product gain, so the envelope *adds* fields around `message` rather than replacing it — and the frontend needed no change at all to keep working.
- **Why a 5xx is replaced wholesale.** An internal fault's own words can name a table, a column, or a query. The caller gets one fixed sentence and the id to quote; the real message and stack go to the log, joined by the same id the request-logging middleware wrote (D34).
- **Alternative considered:** keep the framework shapes and extend them per feature. `error` is an HTTP reason phrase, not a stable machine code, and per-feature shapes are what produced the three in the first place.
- **Cost:** `code` is new contract that nothing in the frontend branches on yet — today it is for logs, support, and Phase 9. No endpoint attaches a business code yet, so the status map is the common path rather than a relic.

### D34 — A request id is propagated, written down, and not trusted
An id that only a client can quote is half a control: it lets a passenger name their request but finds nothing server-side that ever wrote the name down. Two middlewares close the loop, and the header they share is attacker-controlled.

- **Chosen:** `RequestIdMiddleware` accepts an incoming `x-request-id` only when it matches `^[A-Za-z0-9._:-]{1,128}$`, otherwise mints a UUID; either way it puts the id on the request and echoes it on the response. `RequestLoggingMiddleware` writes one line per request — `METHOD path status duration rid=<id>` — on the response's `finish` event. The id also appears in the D33 envelope as `requestId`.
- **Why the value is validated before it is believed.** The header is reflected into a response and a log line. A value containing a newline could forge a second access line, and an unbounded value would bloat every line. A bad value is *discarded and replaced*, not refused, because the request's identity is ours to assign either way — refusing would turn a cosmetic header into a failure mode.
- **Why the access line is written on `finish`.** The status code and the true duration are only known once the response has flushed; a request that throws still reaches it, because the exception filter writes the response first and `finish` fires after.
- **What is deliberately not logged.** No body and no headers beyond the id: a request body can carry a password (`POST /auth/login`) and a header can carry a bearer token, so logging either would make the access log a credential store.
- **Cost:** one log line per request, and the correlation is only as useful as the log retention behind it — which is an operational setting this repository does not own.

### D35 — The rate limiter is global by omission, in memory, and honest about replication
Two endpoints are worth hammering and every authenticated read is work: `register` and `login` can be brute-forced, and a runaway client can spend the database's time. A limiter was decided against in the Phase 2 security review and assigned to this phase, so it lands here.

- **Chosen:** `@nestjs/throttler` registered once as a global `APP_GUARD`. A loose default (120 requests per minute per address, tunable by `RATE_LIMIT_MAX` / `RATE_LIMIT_TTL_MS`), a tighter credentials tier (`@Throttle(AUTH_THROTTLE)`, 10/minute on `register` and `login`), and `@SkipThrottle()` on `HealthController` so a healthcheck can never be the thing that trips it. The refusal is a `ThrottlerException`, so it leaves in the D33 envelope with code `TOO_MANY_REQUESTS` and the message "Too many requests from this address…".
- **Why global by omission.** A new route is limited unless it explicitly opts out, the same fail-closed shape as the JWT guard; opting *in* per route is how a route gets forgotten. It also runs before authentication, so a flood of anonymous requests is capped before any token is verified.
- **Why it is in memory, and what that costs.** Counters live in the process, which is exact for the single instance the MVP runs (D8) and *approximate* the moment the API is replicated: N replicas allow roughly N times the ceiling until a shared store is introduced. That is stated here rather than hidden, and it is the same single-node assumption the in-process matching sweep already makes.
- **Why the tracker is the address, not the user.** The guard runs before authentication, so no principal exists yet; per-address is the honest description of what is actually being counted.
- **Cost:** everyone behind one NAT shares a budget, and the credentials ceiling is fixed in code because a decorator argument cannot read configuration (the global tier is the one a deployment tunes). Both are acceptable at MVP scale, and both disappear with a keyed, shared store.

### D36 — The demo seed is a one-shot service that drives the real services, and it refuses production

A demo scenario has to survive two different kinds of scrutiny: a reviewer who
wants to see every screen populated, and an operator running `docker compose up`
twice on the same volume. A row-inserting script satisfies the first and quietly
fails the second, and it drifts from the code that actually prices a ride.

- **Chosen:** `backend/src/database/seed.ts` boots the real `AppModule` as an application context and calls the same services the API calls (`AuthService`, `TeslaService`, `RideService`, `PaymentService`, `RatingService`). Compose runs it as a one-shot `seed` service between `migrate` and `api`; the API waits for the seed to *complete successfully*, so a failing seed stops the stack instead of being ignored. The flag is off by default, so a container only seeds when the operator asks.
- **Why drive the services instead of inserting rows.** A pool is not a row — it is a sequence of locked claims and lifecycle steps whose whole point is that occupancy, the frozen fare, the balance debit and the audit trail move together (D4, D13, D25). Hand-written `INSERT`s would reproduce each of those rules by hand and eventually disagree with the code that enforces them, and a demo whose numbers contradict the fare engine is worse than no demo. The scenario's fares are therefore *produced*: Nusrat Tk 345.60 and Rafiq Tk 324.00 in a completed shared pool, and Shirin's estimate frozen at Tk 379.50 (PRD §6.2) are what the engine computed, never constants in the script.
- **Why it is idempotent.** The seed recognises the demo driver's deterministic address and exits 0 without touching anything, so `docker compose up` on a persisted volume is safe to repeat. A run interrupted part-way is recovered by dropping and re-migrating, which is also what the Docker path does from a fresh volume.
- **Why production is refused.** `NODE_ENV=production` with the flag on is refused unless `--force` is passed, so a stray `SEED_DEMO_SCENARIO=true` cannot quietly plant demo accounts on a real deployment. The guard is checked before any database connection, using the same `buildConfiguration` the API uses.
- **Cost:** the API now waits on one more one-shot container, and the seed assumes migrations have already run — the Compose graph enforces the order and `npm run seed` documents it. The demo's emails and its one shared password are published in the README on purpose; they are credentials for a throwaway scenario, not for anything real.

### D37 — The trip's stage is a manifest field, and boarding closes at arrive

A driver could accept a request and then go no further. The three lifecycle taps
(`arrive`, `start`, `complete`) had existed in the API since Phase 5, but the
driver screen had no button for them, so the pool sat at `FORMING` for the whole
trip and the demo dead-ended on the Tesla screen.

- **Chosen:** `PoolManifestView.tripStatus` (`RideStatus | null`) reports the state
  the three taps advance — `ACCEPTED`, `DRIVER_ARRIVED`, `STARTED` — and
  `frontend/app/tesla/page.tsx` renders the one next tap from it
  (`NEXT_TRIP_ACTION`). `null` when nobody is aboard.
- **Why a new field and not the existing `status`.** `PoolStatus` is the *pool's*
  lifecycle: it is written `FORMING` when the pool opens and only becomes
  `COMPLETED` at the very end, so it cannot distinguish `arrive` from `start`. A
  screen driving the taps from it had nothing to render, which is exactly the gap
  this fixes. The members' ride state is the thing the taps actually move.
- **Why one shared value, not a status per member.** The pool moves as one:
  `advancePoolLifecycle` refuses unless *every* member is in the step's `from`
  state. So the members are always in the same state, and a single field says so
  once rather than making each client re-derive it.
- **Boarding closes at `arrive` (PRD §5.3).** Deriving a shared `tripStatus` only
  holds if the members cannot disagree, so `claim` now refuses to add a passenger
  once the trip has moved on (`TRIP_UNDER_WAY`), and `poolForFeed` reports zero open
  seats so the feed empties instead of offering an accept that would be refused.
  This is the behaviour the `PoolStatus.ACTIVE` note always described; it is
  enforced here from the members rather than by writing a third pool state.
- **Cost:** the manifest gained a field and the claim path one guard, and the feed
  is empty while a trip is under way — correct, but the empty-state copy
  ("No open requests right now.") does not yet say *why*. `ACTIVE` remains unused.

### D38 — A profile is identity plus optional contact details, and it lives in `auth`

Sign-up collects four things — name, email, password, role. The profile screen
(US-D6, PRD screen D6) is where a person sees and edits who they are, and who they
are is more than a name and an email.

- **Chosen:** two nullable columns on `users` — `mobile_number varchar(20)` and
  `address varchar(255)` — added by `1700000007000-AddUserProfileFields`. They travel
  on `AuthUserView` / `GET /auth/me`, and are written through `POST /auth/profile`.
  A password change is a separate `POST /auth/password`. Both roles get the same
  `/profile`.
- **Why optional, and only on the profile.** Neither field is in the SRS `users`
  shape (§4.1) or the sign-up form, and an empty profile is a complete one — a person
  is allowed not to publish a phone number. `null` is the single representation of
  "not set", and a blank field from the form maps to `null`, so a value can always be
  cleared; a field that can be set but never unset is not fully the person's own.
- **Why `auth` and not a new `user` module.** `docs/architecture.md` already assigns
  "register, login, logout, profile" to `auth`. A module earns its existence for a
  boundary with its own rules (D18), and these columns are written by the same path
  that creates the account; a `user` module here would be a folder around two
  `UPDATE`s.
- **Why the fields are on the view but not the token.** `role` and identity ride in
  the JWT so authorisation never hits the database (NFR-1), but a phone number and a
  home address do not need to be in a cookie that is sent with every request. Keeping
  them out of `TokenClaims` keeps the token small and free of PII the guards never
  read; the client gets them from `/auth/me`.
- **Why POST named actions, not `PATCH`/`PUT`.** No route in this API uses `PATCH` or
  `PUT`; every mutation is a named `POST` (`/auth/login`, `/rides/:id/cancel`,
  `/tesla/arrive`). `/auth/profile` and `/auth/password` follow that, and splitting
  the password into its own endpoint is what lets it be throttled and reasoned about
  like the credential check it is.
- **Why saving the profile re-issues the access cookie.** `name` and `email` are
  signed into the JWT, so after a rename the old cookie would still verify but
  describe the previous identity. Signing again keeps the claims and the row in step
  without a token-version scheme. The password change deliberately does *not* revoke
  the session (see trade-off 6).
- **Cost:** every user read now selects two more columns; a profile save mints a
  token (cheap, and it also refreshes the session); and `POST /auth/profile` answers
  `409` when the email belongs to another account, mirroring registration, with the
  unique index still the real guarantee.

### D39 — Driver history is a pool summary, and a driver's screens share the rail

US-D6 / screen D6 asks for a driver's past trips. The driver screen had no history,
and the landing screen was a dead end with no way back to the driver's own profile.

- **Chosen:** `GET /tesla/trips` returns `DriverTripView[]`; two new pages
  (`/trips` and `/profile`); a role-aware `Sidebar`; and `/tesla`, `/trips`,
  `/profile` all render inside the app shell instead of the global navbar.
- **Why a trip is a pool, not a ride.** A pool carries several passengers to
  *different* destinations — that is the product. So there is no single route to show
  for a trip; the row shows the vehicle, who was aboard, when it finished, and the
  pool total.
- **Why the figure is the pool total, not "earnings".** Settlement only ever debits
  the passenger (`PaymentService`); the driver's wallet is never credited. Labelling
  the sum of frozen fares as earnings would be false, so it is the same pool total the
  manifest already shows (PRD §6.5), and per-passenger fares stay withheld everywhere
  a driver can see.
- **Why `completedAt` comes from `ride_status_history`.** The status history is the
  append-only record of the transition (NFR-4) and cannot be moved by a later write,
  so the date shown is when the event happened. `pools.updated_at` is used only as a
  fallback for a pool whose history is somehow absent.
- **Why the endpoint returns `[]` for a driver with no Tesla** rather than a 404. The
  history page is reachable from the rail from day one, and its D6 empty state is the
  honest answer for someone who has not registered a vehicle yet — a 404 would read
  as a fault on a page the navigation offers.
- **Why the rail is shared.** There is one identity and two sets of screens; a second
  navigation for drivers would drift from the first. Making `/tesla` bare moves it off
  the global navbar, which is accepted: the rail is what persists across the driver's
  requests, history and profile, and the navbar could not.
- **Cost:** four routes now render `Sidebar`, and the passenger's `/rides` still uses
  the navbar, so the two shells coexist by route rather than by a shared layout.

### D40 — A passenger holds one open request at a time, and the database is what makes that true

PRD §5.2 gives a ride states from `REQUESTED` to `COMPLETED` or `CANCELLED`, but nothing stopped a passenger from opening several at once. "One at a time" is a product rule — a person is either waiting for a car or they are not — and it has to hold against a double submit and two open tabs, not only against a reasonable person clicking once.

- **Chosen:** `RideService.createRequest` refuses when the caller already has a ride outside `TERMINAL_RIDE_STATUSES`, answering `409` with "You already have a ride in progress. Complete or cancel it before requesting another." A `TERMINAL_RIDE_STATUSES` list (`COMPLETED`, `CANCELLED`) in `ride-status.enum.ts` defines "open" as its complement, and the partial unique index `uq_ride_requests_one_open_per_passenger` — `UNIQUE (passenger_id) WHERE status NOT IN ('COMPLETED', 'CANCELLED')`, added by `1700000008000-AddSingleOpenRideGuard` — is the same rule at the table.
- **Why the index, and not only the service check.** The check is a read followed by an insert, and those two are not one step: two requests arriving together both read "no open ride" and both proceed. The index serialises them — exactly one insert wins, the loser's `23505` is translated into the same `409`, and every other code path is bound by the table rather than by having remembered to call the service. It is the same argument the `AddTeslaPayBalanceGuard` migration makes (`1700000006002`): the check is where the message lives, the index is where the promise lives.
- **Why terminal is its own list.** `CANCELLABLE_RIDE_STATUSES` and `CLAIMABLE_RIDE_STATUSES` answer different questions about the same lifecycle, so "open" is defined once, from the states that *end* a ride, rather than as a third list that could drift. A ride under way is open; a finished or withdrawn one is not.
- **Why a partial unique index rather than a constraint.** A `UNIQUE` constraint cannot carry a `WHERE`, and this uniqueness is conditional on the ride being open, so the constraint form cannot express it.
- **Why the migration fails loudly if it meets existing duplicates.** Silently cancelling a live trip to satisfy an index would be worse than a migration an operator can see fail. The seed and the demo reset satisfy the rule by construction, so only a hand-built database can trip it.
- **Frontend.** The dashboard's `BookingPanel` disables the request button and states the reason when `PassengerHome`'s `activeRide` is present; the secondary form on `/rides/request` relies on the `409` and shows its message. The gate is a courtesy — the rule is enforced server-side either way.
- **Cost:** `createRequest` now costs one extra read before it writes, and a database that predates the rule must be reset rather than migrated if it holds a passenger with two open rides.

### D41 — TeslaPay is topped up from the app, in whole Taka, through the wallet the API already had

Phase 6 built the simulated wallet and its `POST /wallet/top-up` route, but no screen called it, and the profile's wallet card said "Top-ups are on the dashboard" — copy describing a control that did not exist.

- **Chosen:** one `TeslaPayTopUp` component (quick presets, an amount field, one "Add money" button) rendered on the dashboard and in the profile's wallet card; a `topUp(amountPoysha)` on the auth context that posts and then re-reads the session; and a `topUpSchema` that takes **whole Taka** and mirrors the API's Tk 100,000 ceiling.
- **Why the component is shared.** Two call sites, one component: the dashboard panel and the profile card cannot drift into two ways of funding the same balance.
- **Why the session is re-read instead of trusting the response.** The API answers with the new balance, but the balance is part of the signed-in user the whole app reads from the session. Re-reading `/auth/me` is what keeps the topbar, the profile card and the wallet screen from disagreeing about how much the passenger has.
- **Why whole Taka.** The API takes an integer number of poysha, and `7.10 * 100` is not reliably `710` in binary floating point, so a decimal amount entered here would be a rounding bug waiting to be written. Whole Taka is a small, honest simplification of a simulated wallet, and the one place the browser touches the money (Taka → poysha) is a single integer multiply.
- **Why a passenger only sees it.** `POST /wallet/top-up` is `@Roles(Passenger)`; a driver has no wallet to fund, so the control is not rendered for one rather than being rendered to answer `403`. The API already existed and was not rebuilt — this decision is about the screen, not the endpoint.
- **Cost:** the balance is now editable from two places by design, and only whole-Taka amounts can be added from the UI.

### D42 — A driver drops a passenger's seat, and that ride returns to the pool rather than ending

PRD §5.2 lists E4 among the cases the product must handle: "Driver cancels / no-shows before arrival — ride returns to `REQUESTED`-equivalent visibility for re-matching, passenger is notified, history records the reason." Phase 4 gave a driver three taps for a trip that goes well and none for one that does not, so a driver who could not pick up had no exit at all — and because `hasAssignedPassengers` reads open pools, no way to go offline either.

- **Chosen:** `POST /tesla/pool/members/:membershipId/cancel` (`@Roles(Driver)`), backed by `PoolService.cancelMember`. Under the pool lock it resolves that one membership, checks the ride is still inside the driver's window, returns it to `REQUESTED`, gives the seat back through `releaseSeat`, and writes a history row carrying a reason. If no seats remain the pool closes. The caller then re-runs the matcher. The response is the manifest as it now stands — `{ pool: null }` once the last rider has gone.
- **Why one seat, not the whole trip.** E4's no-show is one rider who never appeared; the others are standing at the same kerb and should still be carried. Dropping a seat leaves a smaller but perfectly coherent pool, because the one pickup zone and the one arrival still hold for everyone left (PRD §6.1). A trip-wide release is still reachable — one passenger at a time — and the *last* seat released is what closes the pool, so nothing is lost by making the seat the unit.
- **Why the ride returns to `REQUESTED` and not `CANCELLED`.** `CANCELLED` is the passenger's ending. Using it would say the passenger withdrew, would drop the request out of the matcher, and would be read by the one-open-request rule (D40) as though nothing were open. E4's words are "`REQUESTED`-equivalent visibility for re-matching", so the ride goes back to where a new request sits and the matcher decides `MATCHED` from there — exactly what the live run showed: `ACCEPTED → REQUESTED → MATCHED`, in that order, in one timeline.
- **Why the window ends at `STARTED`.** `DRIVER_CANCELLABLE_RIDE_STATUSES` is `ACCEPTED` and `DRIVER_ARRIVED`. The first is a trip accepted but not begun; the second is a driver who has reached the pickup — including, deliberately, the no-show E4 names, where a driver standing at the kerb needs a way out. `STARTED` is refused for the same reason the passenger's list excludes it: the riders are aboard, and dropping one would strand them mid-journey. It is also why no re-pricing rule is needed: nothing has been finalised while the trip is still before `STARTED`.
- **Why the reason is a column rather than a convention.** The transition ends in `REQUESTED`, which is also where an untouched request sits, so the history entry alone cannot tell a passenger why their driver vanished. A nullable `reason` on `ride_status_history` (migration `1700000009000`) carries one server-written sentence, and the passenger's timeline renders it verbatim — the same discipline as `statusLabel`, so two screens cannot describe one event in two ways.
- **Why the pool lock, again.** A release moves occupancy, ride status and possibly the pool's own state, which is precisely what the D13 lock exists to serialise: a join racing a release either commits before the membership is read or finds the seat already gone. Scoping the membership lookup to the caller's own open pool is also the authorisation — another driver's membership is simply not found (NFR-1).
- **Cost:** a released request reappears in *that same driver's* feed, because it genuinely is matchable again and nothing forbids a driver re-accepting a request they released. That is a property of the E4 rule, not a defect in it.

### D43 — Deploy the API to Render and the web app to Vercel, with Vercel proxying `/api/v1`

The first deployment attempt (`6c26686`, `62c2fe4`) could not have worked. The API only read `DATABASE_HOST`..`DATABASE_NAME`, while Render hands out one `DATABASE_URL`. The Blueprint declared the database as a `pserv` (a private service, not Postgres) and ran migrations in a `worker` that Render would restart forever. The Dockerfile had been moved to a repo-root build context that neither Compose nor the Blueprint used, so no image built. And the session cookie is `SameSite=Strict` in production, so a page on `*.vercel.app` calling an API on `*.onrender.com` would never send it: sign-in would appear to succeed and every request after it would answer 401.

- **Chosen:** the browser only ever talks to the Vercel host. The web app is built with `NEXT_PUBLIC_API_ENDPOINT=/api/v1`, and `API_PROXY_TARGET` (the Render origin) turns on a `next.config.ts` rewrite of `/api/v1/:path*` to it. The API reads `DATABASE_URL` when present and the discrete variables otherwise; Render's start command runs migrations, then the opt-in seed, then the server.
- **Why a proxy rather than `SameSite=None`.** `None; Secure` is a one-line change, but it makes the session a third-party cookie, and Safari blocks those by default, with Chrome heading the same way. Through the rewrite the cookie is first-party to the Vercel host, keeps `SameSite=Strict`, and CORS stops mattering for the browser at all.
- **Why `DATABASE_URL` is passed alone.** TypeORM lets `host`, `port` and the rest override the parts of `url`, and each of those has a default, so passing both would silently connect to `localhost`. `databaseConnection()` passes one shape or the other, never both, and is unit-tested for exactly that.
- **Why `TRUST_PROXY` is a hop count.** Every request now arrives from a proxy, so without it the D35 limiter would key all users on the proxy's address and throttle them as one. `true` would trust the left-most `X-Forwarded-For` entry, which a client writes for itself; a count of 2 (Vercel, then Render's balancer) takes the address Vercel saw. It defaults to 0, which is right under Compose, where nothing sits in front of the API.
- **Why migrations moved into the start command.** Render's pre-deploy command is not offered on the free plan. Both one-shots are idempotent, so a restart repeats them harmlessly, and a failed migration exits non-zero, failing the deploy rather than serving an out-of-date schema. Compose keeps its separate `migrate` and `seed` services.
- **Cost:** every API call takes one extra hop through Vercel's edge. A caller that bypasses Vercel and hits the Render URL directly has one fewer proxy in front of it, so it can choose the address the limiter sees. That only loosens a coarse backstop (D35); it reaches no data. The hop count is also an assumption about Render's network and should be re-checked if the limiter ever throttles unrelated users together.

### D44 — The base fare is ৳60, and a multi-seat request pays per seat

Commit `6c26686` lowered `BASE_FARE_POYSHA` from 30000 to 6000 and made `estimateFare` multiply the per-seat fare by `seatsRequested`. It shipped inside a deployment commit without a record, so the PRD, the README and the seed's comments went on quoting the ৳300 figures. It is kept as a deliberate product decision and the documents now follow the code.

- **Chosen:** `seatFare = 6000 + distanceCharge − poolDiscount`, `passengerFare = seatFare × seatsRequested`. The distance charge (৳15/km) and the 20%-of-distance pool discount (D23) are unchanged.
- **Effect of ৳60.** At ৳300 the base was most of every fare: a 2 km hop cost ৳330, of which only ৳30 was distance, so the pooling discount was barely visible. At ৳60 the distance charge and the discount are a much larger share of the price.
- **Effect of per seat.** Before this, a 3-seat request paid the same as a 1-seat one while taking all three of a Tesla's seats. The price now tracks the capacity a request consumes (D5).
- **Applied consistently.** The quote, the estimate frozen at request time, and the final fare recomputed at `STARTED` (`PoolService`) all call the same `estimateFare` with the ride's seat count, so the three cannot disagree.
- **Cost:** rides settled before the change keep their stored poysha, which is correct for money already moved. But the ride view derives the displayed discount from today's base, so a ride priced on the old base shows a wrong discount line. Only databases seeded before `6c26686` hold such rides; a fresh deployment has none.

### D45 — The landing page prices routes in the browser, checked against the server by a test

The rebuilt landing (`docs/landing-reference.html`) has a fare calculator a visitor uses before signing in. `POST /rides/quote` and `GET /zones` both require a session, so the landing cannot ask the server. The dashboard's booking form deliberately never calculates fares in the browser (`useRideBooking`), so this is a knowing exception, limited to the signed-out page.

- **Chosen:** `frontend/lib/landing-config.ts` holds the eight seeded zones and the PRD §6.2 rule (D23, D44), written step for step like `fare.ts`: Manhattan distance, the distance charge rounded once, the discount floored, then multiplied per seat. The calculator shows the shared fare, the fare alone and the difference, and says the final fare is set when the ride starts.
- **Kept honest by a test:** `backend/src/ride/landing-fare-parity.spec.ts` compares every route and every seat count (1–3), alone and shared, with `estimateFare`. It also compares the zones with the identity migration's seed. A one-poysha change to either side fails it. This is an addition to the unit tests the earlier phases approved, made for the same reason as the matching test: the rule is something a browser pass cannot check.
- **Rejected:** a public quote endpoint. It would add an unauthenticated route that does nothing but arithmetic, along with rate limiting and an outage path for a page that must render without the API.
- **The booking hand-off:** "Book this seat" goes to `/login?from=&to=&riders=`. After a passenger signs in, they reach `/dashboard` with the same query, and the booking form uses it as the opening selection when both codes are zones the server lists. A driver lands on the plain dashboard. The price the passenger is charged is still the server's quote.
- **Cost:** the zone grid lives in two places and the rule in two languages of intent. The test catches drift in either, but only when the backend suite runs.

## Trade-offs we are knowingly accepting

1. **Denormalised pool capacity (D10):** occupancy can drift from the Tesla's current capacity if a capacity were ever editable. It is fixed at registration, so the drift cannot occur today; a trigger would remove the assumption if that ever changes.
2. **Single-instance deployment:** correctness of seat assignment depends on one database, not on one API instance — the API can be replicated horizontally today. Only migrations are single-flight, enforced by the compose topology.
3. **Polling:** trades latency for simplicity. Documented as assumption A3.
4. **Money in integer poysha:** no fractional poysha exist, so rounding rules are explicit and testable, at the cost of not supporting sub-unit pricing.
5. **In-memory rate limiting (D35):** the counters are per-process, so N API replicas multiply the ceiling until a keyed, shared store is introduced. Exact for the MVP's single instance.
6. **No session revocation on password change (D38):** the JWT is stateless and carries no version, so an already-issued cookie stays valid until it expires. Acceptable while sessions are single-device and short-lived; a `token_version` claim and one guard check would remove the assumption.