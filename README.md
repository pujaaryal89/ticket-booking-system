# Ticket Booking System

Concert ticket booking: React + TypeScript frontend, NestJS (Node + TypeScript) backend, Postgres.
Tiers: **VIP $100**, **Front Row $50**, **GA $10** (USD, stored as integer cents).

The core of the assignment is **preventing double-booking under concurrency** (see [Design](#design)).
The scaling, availability and latency sections describe how the design would grow; they are not implemented.

## Repository layout

```
backend/    NestJS API (modules: auth, users, tiers, bookings)
frontend/   React + Vite UI
docker-compose.yml   postgres + api + web
```

## Run locally

Requires Node 24+ and a Postgres instance (create an empty database named `ticket_booking`).

```bash
# backend
cd backend
cp src/config/.env.example src/config/.env.local   # then set DB_PASSWORD and JWT_SECRET
npm install
npm run migration:run   # create tables
npm run seed            # 3 tiers + 2 demo accounts
npm run start:dev       # http://localhost:3000, Swagger at /docs

# frontend (another terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev             # http://localhost:5173
```

In the UI, log in with a demo account (or create one). Admins (use `admin@example.com`) also get an **Admin** tab (`#/admin`) to create tiers and edit price and stock.
The token is kept in `localStorage` and the UI logs out when it expires or the API answers `401`.

Generate a secret with `openssl rand -hex 32`. Tests: `npm test` (backend, no DB needed).

### Demo accounts (local development only)

| Email | Password | Role |
|---|---|---|
| `demo@example.com` | `password123` | user |
| `admin@example.com` | `admin12345` | admin |

Try the API from Swagger (`/docs`): call `POST /auth/login`, copy `accessToken`, click **Authorize**, paste it.
Or with curl:

```bash
TOKEN=$(curl -s localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"password123"}' | jq -r .accessToken)

curl -s localhost:3000/bookings -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -H "Idempotency-Key: $(uuidgen)" \
  -d '{"tierId":3,"quantity":2,"paymentMethod":"esewa"}'
```

## Run with Docker

The API image contains only the compiled app, so tables are created from the host against the exposed Postgres port:

```bash
cp .env.example .env
cp backend/src/config/.env.example backend/src/config/.env.local   # set JWT_SECRET
docker compose up -d postgres
(cd backend && npm install && npm run migration:run && npm run seed)
docker compose up --build
```

| Service | URL |
|---|---|
| Web | http://localhost:5173 |
| API | http://localhost:3000 |
| Postgres | localhost:5432 (`POSTGRES_PORT`) |

If port 5432 is already taken by a local Postgres, set `POSTGRES_PORT=5433` in the root `.env` and run the host-side migrate/seed with `DB_PORT=5433`.

## API

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | public | creates an account, returns token (role: see below) |
| POST | `/auth/login` | public | returns `{ accessToken, expiresIn, user }` |
| GET | `/tiers`, `/tiers/:id` | public | catalog and live availability |
| POST, PATCH | `/tiers`, `/tiers/:id` | token, **admin** | tier management (`403` for role `user`) |
| POST | `/bookings` | token | requires `Idempotency-Key` header |
| GET | `/bookings/:id` | token | only your own bookings |

Auth was not required by the assignment ("users can be mocked"). I added a minimal JWT login so a booking belongs to a verified identity
instead of a spoofable `X-User-Id` header. Tokens are HS256 and expire after `JWT_EXPIRES_IN_SECONDS` (default 1 hour).
The token carries the user's `role` (`user` or `admin`). Routes declare what they need with `@Roles(UserRole.ADMIN)`;
`RolesGuard` runs after the JWT guard and returns `403` if the role does not match. Today only tier create/update is admin-only.

New registrations are always role `user`. For admin access use the seeded `admin@example.com`. (`REGISTER_AS_ADMIN=true` makes new
registrations admins; it is off by default and only meant for local experiments.) The role is never read from the request body.
The role is never read from the request body. Unset the flag (default is off) anywhere real users can sign up.

## Design

### Booking flow

```
POST /bookings  { tierId, quantity, paymentMethod }   + Idempotency-Key
  0. Idempotency check   key already used? return that booking
  1. TX 1  reserve       atomic stock decrement + insert booking (PENDING), commit   (a few ms)
  2. Payment             simulated charge, OUTSIDE any transaction
  3. TX 2  finalize      success: CONFIRMED + payment reference
                         failure: FAILED + stock returned
```

Three short steps instead of one long transaction. Payment is slow; a transaction held open during payment would hold the
tier's row lock and queue every other buyer of that tier behind it. The `PENDING` status covers the gap.

### Preventing double-booking

Step 1 is one conditional `UPDATE`:

```sql
UPDATE tiers SET available = available - :qty
WHERE id = :id AND available >= :qty
RETURNING price_cents
```

Postgres takes a row lock on the tier. A concurrent request for the same tier blocks until the first transaction commits,
then (default `READ COMMITTED`) **re-evaluates the `WHERE` against the newest committed row**. Two buyers can never both take the
last tickets: the loser updates 0 rows and gets `409 Conflict`. No `SERIALIZABLE` isolation or `SELECT ... FOR UPDATE` is needed.

Layers of protection:
1. The conditional update (primary).
2. `CHECK (available >= 0)` on the table (backstop; a bug cannot oversell).
3. The booking insert is in the same transaction, so if it fails the decrement rolls back.
4. The price comes from the locked row (`RETURNING`), not a separate read, so amount = quantity x price at the moment of the lock.

Every later status change is guarded by the current status so it happens **exactly once**:

```sql
UPDATE bookings SET status = 'failed' WHERE id = :id AND status = 'pending'
-- stock is only returned if this updated 1 row
```

If the cleanup job already expired the booking, this matches 0 rows and stock is not released twice.

### Idempotency

`POST /bookings` requires an `Idempotency-Key` header, stored in a column with a **unique index**.
- Same key and same request: the original booking is returned (a client retry never charges or reserves twice).
- Same key, different request: `422`.
- Two identical requests racing: both miss the lookup, the unique index lets one insert win, the other gets `23505`
  on `UQ_bookings_idempotency_key`. Its transaction rolls back (restoring its stock) and it returns the winner's booking.

If a retry arrives while the first request is still in payment, it returns the booking as `pending`; clients poll `GET /bookings/:id`.

### Payment failure and expiry

Payment is simulated (`PAYMENT_FAILURE_RATE`, default 0.2; 50-200 ms latency). A failed payment still returns `201` with
`status: "failed"` and the stock goes back. A cron job (every minute) expires `PENDING` bookings older than 10 minutes and
returns their stock in a single SQL statement, so a crash cannot leave bookings and stock out of step.
Known edge case: if a payment succeeds after its booking was expired, the booking stays expired and a warning is logged
("paid but expired, refund needed"). A real system would trigger a refund.

### What was verified

Run by hand against a real Postgres (the automated e2e specs are not written yet):

| Scenario | Result |
|---|---|
| 20 parallel bookings for a tier with 5 left (`PAYMENT_FAILURE_RATE=0`) | exactly 5 x `201`, 15 x `409`, final stock 0 |
| Same idempotency key sent twice | same booking returned, stock decreased once |
| Payment failure (`PAYMENT_FAILURE_RATE=1`) | booking `failed`, stock restored |
| Stale `PENDING` booking (11 min old) | expired by the cron job, stock released |
| Missing, tampered or expired token | `401` |
| `user` role on `POST`/`PATCH /tiers` | `403`; `admin` gets `201`/`200` |

## Availability (99.99%), scale (1M DAU, 50k concurrent), p95 < 500 ms

None of this is implemented; this is how the design would achieve it.

### Assumptions

- 1M DAU with a 50k concurrent peak. Browsing dominates: if each connected user makes about one request every 10 s, that is roughly
  **5k requests/s**, mostly `GET /tiers`.
- Booking is a small fraction of that, but an on-sale moment is spiky: assume a few hundred to a few thousand booking attempts per second.
- Stock is **three counters** (one row per tier), so the hot spot is write contention on those rows, not data volume.

### Availability: 99.99% (about 52 minutes of downtime a year)

- **Stateless API**: no session state in the process (the JWT is self-contained, idempotency lives in the DB), so instances are
  interchangeable. Run at least 3 across availability zones behind a load balancer with health checks, autoscaling and rolling deploys.
- **Database is the single point of failure**: managed Postgres (RDS or Aurora, or Patroni) with a synchronous standby in a second AZ and
  automatic failover (typically 30-60 s). Point-in-time recovery plus tested backups. Failover is rare, so it fits the downtime budget.
- **Degrade gracefully**: `GET /tiers` is served from cache/CDN, so browsing survives a short database outage. Only booking needs the primary.
- **Retries are safe**: idempotency keys let clients and load balancers retry through a failover without double-booking.
- **Dependencies**: timeouts and a circuit breaker around the payment provider; a slow provider must not exhaust API workers.
- **Multi-region**: static frontend on a CDN; API in the nearest region. Because stock is one global counter, **writes go to one primary region**
  (strong consistency). A second region holds an async replica for disaster recovery (RPO of seconds, RTO of minutes).
  Active-active would require splitting inventory per region, which trades "exact remaining count" for latency.

### Scale: 1M DAU, 50k concurrent

- **Reads (the bulk)**: cache `GET /tiers` at the CDN/edge with a short TTL (1-5 s) and stale-while-revalidate. Availability may lag by a second or
  two; booking remains exact because the database decides. This takes most of the 50k concurrent users off the database.
- **API tier**: horizontally scale; CPU-light, bounded by database connections, so use a connection pooler (PgBouncer) in front of Postgres.
- **Hot row contention**: all GA bookings update the same row, serialized by its lock. With transactions of a few milliseconds that is on the
  order of hundreds of bookings per second per tier. If that is not enough, in order of effort:
  1. **Sold-out fast path**: cache a "sold out" flag so doomed requests return `409` without touching the database.
  2. **Virtual waiting room / queue** in front of booking: admit users at the rate the database can serve. Fairer and cheaper than letting 50k hit one row.
  3. **Shard the counter**: split a tier's stock into N rows (`available/N` each), pick a bucket, fall back to others. Raises throughput N-fold,
     at the cost of "sold out" needing a check across buckets.
  4. **Redis atomic counter (Lua) as an admission gate**, with Postgres as the source of truth. Fastest, but two systems must agree on stock.
- **Read replicas** for anything not needing the latest stock (booking history, admin views).
- **Global users**: a CDN for assets and the cached catalog gets most users a fast first response. USD only, so no currency logic.

### Performance: booking p95 < 500 ms

- The booking transaction is one conditional `UPDATE` plus one `INSERT`, a few milliseconds with the primary key and unique index.
  Transactions are kept short because the payment call is outside them.
- Keep the API and the primary database in the same region (network round trips dominate). Pool connections.
- **The risk is payment**: the simulated 50-200 ms fits the budget, but a real provider takes seconds. For production, `POST /bookings`
  would return `202` with `pending` right after the reservation, and the result would arrive by webhook or polling. The status flow
  (`pending` -> `confirmed` / `failed` / `expired`) already supports this.
- Verify with a load test (for example k6) tracking p95/p99 and 409 rates at peak. **This has not been done.**
- Observability: request latency histograms per route, DB lock wait time, pool saturation, and the count of `pending` bookings.

## Trade-offs and decisions

| Decision | Alternative | Why |
|---|---|---|
| Conditional `UPDATE ... WHERE available >= n` | `SELECT FOR UPDATE` then `UPDATE`; optimistic version column; `SERIALIZABLE`; Redis counter | One round trip, correct under `READ COMMITTED`, no retry loops. Optimistic locking performs badly on a hot row. Redis is faster but adds a second source of truth. |
| Reserve, then pay, then confirm (`PENDING` state) | Hold the transaction open during payment; charge first | Short locks keep p95 low and don't block other buyers. Cost: expiry job and the paid-but-expired edge case. |
| Stock as a **counter per tier** | One row per seat/ticket | The assignment sells quantities per tier, with no seat map. Counters are simpler and cheaper. A seat map would need per-seat rows and locking. |
| Postgres | NoSQL / in-memory | Need transactions, constraints and a unique index; the data is small and relational. |
| Idempotency key in a unique DB column | Redis with TTL | Same transaction as the booking, so no gap between "key stored" and "booking created". Cost: keys are never purged. |
| Money as integer cents, USD only | Decimals / multi-currency | No rounding errors; the assignment asks for one display currency. |
| `timestamptz` everywhere | `timestamp` | Users are global; avoids timezone ambiguity. |
| Migrations, `synchronize: false` | Auto-sync schema | Reviewable, repeatable schema changes; no accidental drops. |
| Cleanup job in-process (`@nestjs/schedule`) | Dedicated worker / `pg_cron` | Simplest. With several API instances every instance runs it; that is safe because the statement is idempotent and guarded by status, just redundant. |
| Minimal JWT auth with seeded demo users | Fully mocked `X-User-Id` | Bookings tied to a verified identity. No user management UI. |
| Failed payment returns `201` with `status: failed` | An error status | The booking exists and has a result; the client always handles one shape. |

## Known gaps

- **Automated tests are minimal**: unit specs only check wiring. The e2e files for concurrency, idempotency and payment failure are empty;
  those scenarios were verified by hand (table above).
- **Docker** does not run migrations or the seed itself (see the run steps).
- No refund flow for the paid-but-expired case, no rate limiting, no load test.
