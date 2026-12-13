# Ticket Booking System

Concert ticket booking app: React + TypeScript frontend, NestJS (Node + TypeScript) backend, Postgres.
Tiers: **VIP $100**, **Front Row $50**, **GA $10**. Prices in USD.

> Status: scaffolding. Frontend and backend boot; the data layer and booking logic are in progress.

## Repository layout

```
backend/    NestJS API (modules: users, tiers, bookings)
frontend/   React + Vite UI
docker-compose.yml   postgres + api + web
```

## Run with Docker

```bash
cp .env.example .env      # optional; defaults are used if absent
docker compose up --build
```

| Service | URL |
|---|---|
| Web | http://localhost:5173 |
| API | http://localhost:3000 |
| Postgres | localhost:5432 |

## Run locally

Requires Node 24+ and a Postgres instance.

```bash
# backend
cd backend
cp src/config/.env.example src/config/.env.local
npm install
npm run migration:run   # create tables
npm run seed            # tiers + demo users (demo@example.com / password123, admin@example.com / admin12345)
npm run start:dev

# frontend (another terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Tests (backend): `npm test`, `npm run test:e2e`.

## Design

### Preventing double-booking
Stock is decremented atomically inside a DB transaction:

```sql
UPDATE tiers SET available = available - :n WHERE id = :id AND available >= :n
```

Zero rows updated means sold out (HTTP 409). A `CHECK (available >= 0)` constraint is a backstop.
Tiers in one booking are locked in a fixed order to avoid deadlocks.
Booking flow: reserve stock -> simulated payment -> confirm, or release stock on failure.
Stale `PENDING` bookings are released by a cleanup job.

### Idempotency
`POST /bookings` takes an `Idempotency-Key` header, backed by a unique column, so retries do not create duplicate bookings.

### Availability (99.99%), scale (1M DAU, 50k concurrent), p95 < 500ms
_To be written: stateless API behind a load balancer, multi-AZ Postgres with failover and read replicas for catalog reads,
cached `GET /tiers`, queueing or a virtual waiting room for peak demand, regional edge/CDN for global users._

## Trade-offs
_To be written._
