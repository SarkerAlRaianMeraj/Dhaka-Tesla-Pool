# Project Plan — Dhaka Tesla Pool MVP

**Version:** 2.0.0-draft
**Status:** Approved. Derived from `PRD_Dhaka_Tesla_Pool.md` and `SRS_Dhaka_Tesla_Pool (1).md`.
**Change from v1:** testing was moved out of every phase into a single phase near the end, to keep the build moving. Each coding phase therefore ends with a green build, a green lint, and a manual click-through of its slice — not with tests. Phase 9 writes exactly the six behaviours the brief requires.

## Delivery strategy

Every phase ships something you can click through in a browser. No feature work lands on `master` directly; work happens on `feature/*` branches and is merged when the phase gate is met.

| # | Phase | Branch(es) | Slice delivered | Gate |
|---|---|---|---|---|
| 0 ✅ | Foundation | `feature/scaffold` | Both apps boot, `/api/v1/health` returns 200, container stack, docs | build, lint, unit, e2e, live probe |
| 1 | Identity & the cast | `feature/auth-registration`, `feature/zones-reference` | Sign up/in as passenger or driver → role-aware home screen; zone list served | build, lint, click-through |
| 2 | Request & fare | `feature/ride-request`, `feature/fare-engine` | Passenger requests a ride and sees an exact fare before confirming; history and cancel | build, lint, click-through |
| 3 | Tesla & matchable feed | `feature/tesla-registration`, `feature/matching-engine` | Driver registers Bullet (3 seats), goes online, sees only matching requests | build, lint, click-through |
| 4 | **Pooling & capacity** ⚠️ | `feature/pool-assignment`, `feature/capacity-locking` | Accept → pool opens → second rider joins → last seat claimed | build, lint, click-through, e2e |
| 5 | Lifecycle, audit & final fare | `feature/ride-lifecycle`, `feature/fare-finalisation`, `feature/history-audit` | Arrive → Start → Complete; final fares with sharing discount; timeline reconstructs everything | build, lint, click-through |
| 6 | Money & trust | `feature/payment-teslapay`, `feature/rating` | Cash or TeslaPay settlement with top-up; driver rating | build, lint, click-through |
| 7 | Hardening & isolation | `feature/access-control-audit`, `feature/logging-security` | Cross-account attempts refused everywhere; error envelope; request-id logging | build, lint, click-through |
| 8 ✅ | Reproducibility & delivery | `feature/docker-compose`, `feature/seed-demo` | One command from an empty machine to a migrated, seeded demo | build, lint, click-through |
| 9 | **Testing** | `feature/test-capacity`, `feature/test-lifecycle`, `feature/test-isolation`, `feature/test-concurrency` | The six required behaviours, including a genuinely overlapping concurrent claim race | all suites green |
| 10 | Docs, deploy & release | `feature/docs-architecture`, `feature/readme-ai-usage`, `feature/scaling-bonus` → `pre-release` → `release/v1.0.0` | Architecture, ERD, decisions, scaling reasoning, README with justification, deployment, release cut | submission checklist walked item by item |

**Unplanned work delivered between phases — `feat/kinetic-passenger-dashboard`.** The
passenger home screen was rebuilt from an uploaded design specification after Phase 3
merged. It is a presentation slice, not a phase: it adds no endpoint, no migration and
no product rule, and every figure it shows already existed in the API. It was done
before Phase 4 because the screen is where a pooling demo is first seen, and it needed
to be honest about what the API can and cannot answer — `docs/decisions.md` D29/D30,
PRD §9.3 A6–A8, and the brief itself committed as the design source. Consequences a
reviewer should know: the last-ride strip stays invisible until a ride reaches
`COMPLETED` (Phase 5), the progress track only advances once Phase 4 assigns a driver,
and the map stays illustrative until a geo provider is introduced (PRD §9.2).

```mermaid
flowchart LR
    P0[0 Foundation done] --> P1[1 Identity]
    P1 --> P2[2 Request and fare]
    P2 --> P3[3 Matchable feed]
    P3 --> P4[4 Pooling and capacity]
    P4 --> P5[5 Lifecycle and audit]
    P5 --> P6[6 Money and trust]
    P6 --> P7[7 Hardening and isolation]
    P7 --> P8[8 Docker and seed]
    P8 --> P9[9 Testing]
    P9 --> P10[10 Docs deploy release]
    P10 --> R[release/v1.0.0]
```

## Requirement → phase coverage

| Phase | SRS / brief requirements closed |
|---|---|
| 0 | NFR-5 groundwork; brief §9 architecture-first; §10 git hygiene begins |
| 1 | FR-P1, FR-D1, FR-M1, NFR-1, NFR-3 |
| 2 | FR-P2, P3, P5, P6, FR-F1, F2, NFR-3, NFR-6 |
| 3 | FR-D2, D3, FR-M2, M3 |
| 4 | FR-D4, FR-R1, R2, R4, **FR-C1**, **NFR-2** |
| 5 | FR-P4, D5, D6, FR-R3, R5, NFR-4, NFR-3 |
| 6 | FR-F3, optional Payment + Rating (SRS §4.3) |
| 7 | NFR-1 (exhaustive), NFR-3, NFR-4; brief §6 logging / security / error handling |
| 8 | NFR-5, NFR-8 groundwork, brief §6 Docker + §12 seed |
| 9 | SRS §7.3 and brief §12 — the six required behaviours, proven |
| 10 | NFR-8, SRS §7.1 / §7.5 / §7.6 / §7.8, brief §7.5 / §13 / §14 |

## The visual layer, delivered ahead of the phase list

The Kinetic Glass Rails design was applied to every route before the numbered phases
finished, and it is recorded here rather than folded into a phase so it is not
mistaken for phase scope that has not happened yet.

- **Delivered under Phase 4a** (`/dashboard`) and **4b** (the remaining eight routes
  and the three loading boundaries), tracked in `AI_USAGE.md` and `docs/decisions.md`
  D29–D31.
- **It closes no requirement**, and deliberately so. It changes how the existing
  requirements are presented, not which of them are satisfied. The one hard rule
  carried from 4a is unchanged: every figure on screen comes from the API, so no
  phase inherits fabricated numbers from a restyled screen.
- **What it commits later phases to.** Phases 5–8 must keep routing every new surface
  through `frontend/components/ui/` and the `kinetic` daisyUI theme, and must not
  introduce a second panel recipe. A new route that hard-codes a colour or a radius
  is a defect against this plan, not a style preference.
- **What it defers.** There is no dark mode (D31), and visual-regression testing is
  not part of this plan. The nine routes are covered by 227 browser checks that assert
  the theme, palette, radius, chrome and overflow on every one of them, but those are
  throwaway harnesses, not a committed suite — Phase 9 is still where testing is
  meant to be demonstrated.

## Working rules (every phase)

1. **Merge gate** — a branch merges into `master` when build and lint are green and the slice has been clicked through end to end. Commits are conventional (`feat(scope): …`, `fix(…)`, `docs(…)`, `chore(…)`, `test(…)`, `refactor(…)`, `build(…)`). No "update"/"fix"/"final" commits, no filler commits.
2. **Tests are a phase, not a per-phase tax** — Phases 1–8 write no test files; Phase 9 covers the six required behaviours. Known consequence: a regression introduced in Phase 4 surfaces in Phase 9, when fixing it costs more. Mitigated by the build + lint gate and by Phase 7 staying a real phase, since ownership isolation has no test behind it in this plan and must therefore be written carefully rather than retrofitted. **One exception was approved in Phase 3:** `backend/src/tesla/matching.spec.ts`, kept because PRD §5.4 traces user story D3 to a matching unit and because the Phase 3 feed is unfiltered, so a wrong matching predicate is invisible to the browser pass until Phase 4. **A second exception was approved in Phase 4:** the pooling slice ships a committed e2e suite (`test/helpers.ts`, `test/pooling.e2e-spec.ts`, `test/seat-claim-race.e2e-spec.ts`, run via `npm run test:e2e`), because FR-C1/NFR-2 — capacity under concurrency — is the one requirement a browser pass cannot vote on, and a claim race is a defect that only exists between two threads. Both exceptions have the same shape: they witness a rule that cannot be *clicked*, and they run alongside `matching.spec.ts` without replacing Phase 9, which still owns the six formal behaviours. See `AI_USAGE.md`.
3. **Demo checkpoint** at the end of every phase; those recordings feed the six-minute video (brief §13).
4. **Long-lived branches** — `master` → `pre-release` → `release/v1.0.0`. Feature work never lands on `master` directly (brief §10, §16).
5. **Docker truth** — develop against a local PostgreSQL; compose is authored in Phase 0 and verified in Phase 8. Docker was installed on the development machine partway through Phase 8, so the stack was then run for real rather than only reviewed: `docker compose up --build` reached a migrated, seeded demo, and a second `up` re-ran both one-shots as no-ops.
6. **Assumptions are logged** the moment they are made, into `PRD_Dhaka_Tesla_Pool.md` §9.3 and `docs/decisions.md` (brief §17).
7. **AI usage is disclosed as it happens** in `AI_USAGE.md`, including one accepted and one rejected suggestion (SRS §7.6).
8. **Cast consistency** — Jashim/Bullet, Nusrat, Rafiq, Shirin in seed data, docs, and later tests. Never `user1`/`driver1` (brief §12, §16).

## Gate interpretation

Phase 0's gate reads "migrations apply to an empty DB". Phase 0 ships the migration *runner* and no migration files, so the gate is satisfied by the runner connecting and reporting cleanly against an empty database. The first real migrations (`users`, `zones`) are Phase 1 work, and every later phase's click-through includes applying them.

## Critical path: Phase 4

Phase 4 carries the only genuinely hard requirement — seat capacity under concurrency (FR-C1, NFR-2) — plus the largest number of assumptions, and it is the climax of the demo. Its two schema decisions (one active pool per Tesla, fixed lock order — `docs/decisions.md` D12/D13) are written down before the code, because they change the schema. It gets the most careful review and the most explicit trade-off documentation.

Its gate reads "build, lint, click-through, e2e": the pooling journey suite and the
claim-race witness shipped with the phase (commit `test(api): the pooling journey
and its race, as committed e2e specs`), so the hardest requirement is re-proven every
time the build runs, not only at Phase 9. This is the second approved exception to
the no-test-files rule — same shape as Phase 3's `matching.spec.ts`: a rule the
browser pass cannot confirm by clicking — here, one seat at a time under concurrency.

## What Phase 7 turned out to be

The phase row names three things — cross-account attempts refused everywhere, an error envelope, and request-id logging. It was delivered as written, plus one item the Phase 2 security review had explicitly deferred to it.

- **Isolation was already enforced**, route by route, from Phase 1 onward: the acting account comes from the token, never from the request. Phase 7's work was therefore to *prove* it rather than to add it, which is what "exhaustive" in NFR-1 asks for — a live assertion matrix over every endpoint (anonymous 401, wrong-role 403, cross-account 404, no identity leak in the feed).
- **The envelope and logging** are `common/filters/all-exceptions.filter.ts` and the two middlewares in `common/middleware/`, recorded as D33 and D34.
- **The rate limit** — `@nestjs/throttler` as a global guard — is the part the row did not name but the security review assigned here and `AI_USAGE.md` recorded. It is the one place Phase 7 changed the dependency list, and it is why this phase's verification includes a limiter probe and not only the isolation matrix (D35).

## What Phase 8 turned out to be

The phase row names a delivery outcome — one command from an empty machine to a
migrated, seeded demo — and it is delivered as two slices in the order the branches
list them: the seed (`feature/seed-demo`), then the Compose wiring
(`feature/docker-compose`).

- **The seed drives the real services rather than inserting rows.** It boots the
  `AppModule` as an application context and calls the same `AuthService`,
  `TeslaService`, `RideService`, `PaymentService` and `RatingService` the API calls,
  so the scenario's fares are the fare engine's output and cannot drift from it. The
  brief's cast is fixed (Jashim/Bullet, Nusrat, Rafiq, Shirin) and no `user1`/`driver1`
  appears. Recorded as D36.
- **Compose gains one service and one dependency edge.** A one-shot `seed` service
  runs after `migrate` and before `api`; the API now waits on the seed
  (`service_completed_successfully`) instead of on the migration directly, so the
  ordering is `db → migrate → seed → api → web`. The seed exits 0 without touching the
  database when `SEED_DEMO_SCENARIO` is false, so the edge is harmless either way.
- **Docker truth is now demonstrated, not deferred.** Docker was installed on the
  development machine during the phase, and `docker compose up --build` was run end to
  end: `db` reached healthy, the one-shot `migrate` exited 0 after applying all eight
  migrations, the one-shot `seed` exited 0 and produced the scenario, and `api` and `web`
  reached healthy — the whole `db → migrate → seed → api → web` ordering exercised rather
  than reviewed. The API's health probe reported the database up, the demo signed in and
  answered every screen's request, and a second `up` re-ran both one-shots as no-ops with
  the row counts unchanged. `DB_PORT` was added to make the db's host port configurable,
  because the development machine already runs PostgreSQL on 5432.

## Acceptance

Each phase's gate plus the MVP acceptance criteria in `PRD_Dhaka_Tesla_Pool.md` §7.2, walked item by item against the brief's §14 submission checklist before `release/v1.0.0` is cut.