# Architecture — Dhaka Tesla Pool

**Status:** Phases 0–6 complete — identity, sessions, zones, ride requests with server-validated fares, Tesla registration and the matchable feed, pooling with database-enforced capacity, the driver lifecycle, and Cash/TeslaPay settlement with rating. Phase 7 adds the cross-cutting error, logging and rate-limit layer described in §6. This document grows as the system is built; the implementation must match what is documented here, and this file is updated when the architecture changes.

## 1. System view

```
Browser
  └── Next.js App Router web app (role-aware: one app, not two)
        │  HTTPS · JSON · httpOnly session cookie
        │  (Authorization: Bearer accepted as a fallback for scripts)
        ▼
NestJS REST API  /api/v1
  guards ── validation ── services ── TypeORM ── PostgreSQL
        ▼
PostgreSQL (the only source of truth for capacity)
```

Three tiers, one process each for the MVP. No message queue, no cache, no microservice split — see `docs/decisions.md` for why each omission is a deliberate call rather than a missing feature.

The web app listens on 3001 because the API owns 3000 (D20). The session is a signed JWT in an httpOnly cookie rather than a server-side session (D15, D18), which is why every authenticated screen is client-rendered: the browser holds the cookie, not the Next.js server.

## 2. Module map (backend)

Each feature is a folder directly under `src`, holding its module, controller, service, and entities — the shape `backend/rules.md` prescribes.

| Folder | Responsibility | Phase |
|---|---|---|
| `config` | Environment validation, typed configuration | 0 |
| `common/middleware` | Request-id propagation (sanitised) and the access log | 0, 7 |
| `common/filters` | The one error envelope every failure leaves in | 7 |
| `common/throttling.ts` | The rate-limit tiers, in one place | 7 |
| `common/guards`, `common/decorators` | JWT authentication and the role guard | 0, 1 |
| `health` | Liveness/readiness probe, including a database ping | 0 |
| `database` | Shared DataSource options, migration runner, seeds | 0+ |
| `auth` | Register, login, logout, profile; JWT issuance; password hashing | 1 |
| `user` | The `User` entity only — identity endpoints belong to `auth` (D21) | 1 |
| `zone` | Zones, corridors, and the cached zone reference read | 1 |
| `ride` | Ride requests, the fare rule, the quote, and cancellation | 2, 5 |
| `vehicle` | Tesla registration, capacity, driver availability | 3 |
| `pool` | Pool creation, seat assignment, capacity enforcement | 4 |
| `payment` / `rating` | Cash and TeslaPay settlement, driver rating | 6 |

Business rules that need no I/O — the fare model, the matching rule, and the ride state machine — live with the service that owns them rather than in a separate layer. Each is exported as a pure function or a lookup table so it can be read, hand-checked against FR-F1, and lifted into its own module in Phase 9 without being rewritten. There is no `src/domain` folder: the course standard does not define one, and a rule that is never reused outside its service does not need a home of its own.

## 3. Data model

The entity set follows SRS §4.3: User, Tesla/Vehicle, RideRequest, Pool, PoolMembership, StatusHistory, Payment, Rating, plus the `zones`, `corridors`, and `zone_corridors` reference tables required by FR-M1 (D9). Every primary key is a UUID (D16) and the schema is built from versioned migrations rather than `synchronize` (D17).

Phase 1 has created: `users`, `zones`, `corridors`, `zone_corridors` — the first migration, `1700000001000-CreateIdentitySchema.ts`, which also seeds the eight zones and four corridors. Phase 2 adds `ride_requests` and `ride_status_history` in `1700000002000-CreateRideRequests.ts`. Migrations and the ERD are produced with the schema; the authoritative column-level diagram is generated from the entities and kept in step with them.

`ride_requests` holds the passenger, both zones as foreign keys (D22), seats, distance, the integer fare estimate, and the current status. `ride_status_history` is append-only: every state change adds a row rather than overwriting one, so a ride that was matched and then cancelled is distinguishable from one that never was. Its `from_status` is nullable because the first row of every ride is its creation. The current status is still stored on `ride_requests`, because that is what every read and every future match query needs.

A ride stores the distance and the estimate it was created with, and never the pooled fare. The estimate is the price the passenger was actually shown and must not drift if the fare rule is later corrected; the pooled fare depends on occupancy, which is unknown until the trip starts (PRD §6.2).

## 4. Capacity enforcement

Seat assignment is a single database transaction: the pool row is locked, occupancy is re-read under the lock, and the capacity check and occupancy write happen together. A database `CHECK` constraint refuses to store occupancy above capacity, so the guarantee survives any future code path that forgets the check. See `docs/decisions.md` for the full trade-off.

## 5. Diagrams

- Architecture: this document, §1
- ERD: `docs/erd.md` (produced with the migrations, Phase 2)
- Ride/pool lifecycle: `docs/decisions.md` §5 (produced Phase 5)

## 6. Errors, logging and rate limiting

Three cross-cutting concerns that every route shares, added in Phase 7. Each is a global provider rather than a per-controller addition, so a new endpoint inherits all three.

**One error envelope.** `common/filters/all-exceptions.filter.ts` catches everything and answers with the same shape:

```
{ statusCode, code, message, method, path, requestId, timestamp }
```

`message` keeps its framework type (`string | string[]`) so the frontend's existing join still works; `code` is stable and machine-readable (`UNAUTHENTICATED`, `CONFLICT`, `TOO_MANY_REQUESTS`, …). A 5xx is replaced with a fixed sentence and its real message and stack go to the log; a 4xx passes its message through. See D33.

**A request id that is written down.** `RequestIdMiddleware` accepts a client-supplied `x-request-id` only when it is short and made of log-safe characters, otherwise mints a UUID, and echoes it on the response. `RequestLoggingMiddleware` writes one `METHOD path status duration rid=…` line when the response finishes. The same id appears in the error envelope, the response header, and the access line, so the id a passenger quotes finds their exact request and no credentials are ever logged. See D34.

**Rate limiting, global by omission.** `@nestjs/throttler` is registered once as a global `APP_GUARD`, so a route is limited unless it opts out with `@SkipThrottle()` — the same fail-closed shape as the JWT guard. The default is loose (120 requests/minute per address, tunable with `RATE_LIMIT_MAX` / `RATE_LIMIT_TTL_MS`), `register` and `login` tighten to ten a minute, and `HealthController` opts out so a healthcheck can never trip it. A refusal is a 429 in the envelope above. The counters are in-process: exact for the single MVP instance, approximate under horizontal scaling (D35).

## 7. Who may read and write what

NFR-1 is enforced in two layers, and the split is deliberate.

- **Role** — `JwtAuthGuard` answers "is this caller signed in", and `RolesGuard` answers "may this role do this", from a `@Roles` decorator on the route. Passenger surfaces (`/rides`, `/wallet`) and driver surfaces (`/tesla`, `/tesla/trips`) are disjoint, while `/profile`, `/auth/me`, `/auth/profile` and `/auth/password` serve both roles: an anonymous caller gets 401, a signed-in caller in the wrong role gets 403.
- **Ownership** — the acting account is taken from the verified token (`@CurrentUser`), never from a body or path parameter. Every ride, wallet and Tesla read or write is scoped by that id in the query, so a request for another account's resource returns **404, not 403** — the refusal does not confirm that the row exists.

The one deliberate cross-account read is the driver's pool manifest, which names the passengers aboard because the driver has to know who is in the car. The passenger-facing ride view never carries another member's identity, and the matchable-request feed carries none at all: it lists a request's two zones, never who made it.
