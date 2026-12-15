# Coca-Cola Music Concert – Ticket Booking

A small app for booking concert tickets.

- **Frontend:** React + TypeScript (Vite)
- **Backend:** NestJS (Node.js + TypeScript)
- **Database:** Postgres

There are three ticket types (we call them **tiers**):

| Tier | Price |
|---|---|
| VIP | $100 |
| Front Row | $50 |
| GA (general admission) | $10 |

All prices are in US dollars. Money is stored as whole cents (for example $10 = `1000`), so there are no rounding errors.

### Links (once it is running)

| What | URL |
|---|---|
| Web app | http://localhost:5173 |
| Admin page | http://localhost:5173/#/admin |
| API | http://localhost:3000 |
| **API docs (Swagger)** | **http://localhost:3000/docs** |

Swagger is turned off when `NODE_ENV=production`.

### Log in (demo accounts)

The seed step creates two accounts. They are for local testing only.

| Role | Email | Password | What you can do |
|---|---|---|---|
| **User** | `demo@example.com` | `password123` | Book tickets and see **My bookings** on the home page |
| **Admin** | `admin@example.com` | `admin12345` | Everything a user can do, plus the **Admin** page (http://localhost:5173/#/admin) to add tiers and change price or stock |

The **Admin** link in the top bar only appears when you are logged in as the admin.
You can also create your own account on the login page; new accounts are always normal users.

**The most important part of this project is that two people can never buy the same ticket.**
How this works is explained in [How double-booking is prevented](#how-double-booking-is-prevented).

---

## Contents

1. [What the app does](#what-the-app-does)
2. [How to run it](#how-to-run-it)
3. [API](#api)
4. [How a booking works](#how-a-booking-works)
5. [How double-booking is prevented](#how-double-booking-is-prevented)
6. [Tests](#tests)
7. [Scaling, availability and speed](#scaling-availability-and-speed) (design only, not built)
8. [Trade-offs and decisions](#trade-offs-and-decisions)
9. [What is missing](#what-is-missing)

---

## What the app does

| Assignment requirement | What I built |
|---|---|
| Ticket catalog with VIP, Front Row, GA | Three tiers with fixed prices, shown as cards on the home page |
| See available tickets and quantity per tier | Each card shows how many tickets are left. The number refreshes after every booking |
| Book 1 or more tickets | Pick a tier, choose a quantity (1–10) and a payment method, press **Book and pay** |
| No double-booking | Handled in the database (see below) and tested with parallel requests |
| Global users, USD | One currency (USD). Times are stored with time zone and shown in each user's local time |
| Payment | Real **eSewa** and **Khalti** sandbox checkouts (see [Payments](#payments-esewa-and-khalti-sandbox)) |
| Auth not needed | I added a simple login anyway, so each booking belongs to a real user (see [why](#login-and-roles)) |

Extra features:

- **My bookings** list on the home page, newest first, 10 per page.
- **Admin page** (`#/admin`) to add tiers and change price or stock. Log in as `admin@example.com` / `admin12345` to see it.

---

## How to run it

### Option A: run on your machine

You need **Node 24+** and **Postgres**. Create an empty database called `ticket_booking`.

**1. Backend**

```bash
cd backend
cp src/config/.env.example src/config/.env.local
# open .env.local and set DB_PASSWORD and JWT_SECRET
# (make a secret with: openssl rand -hex 32)

npm install
npm run migration:run   # creates the tables
npm run seed            # adds the 3 tiers and 2 demo accounts
npm run start:dev       # API on http://localhost:3000
```

API docs (Swagger) are at http://localhost:3000/docs.

**2. Frontend** (in a second terminal)

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev             # app on http://localhost:5173
```

### Option B: run with Docker

The API container does not create the tables itself, so you run the migration and seed from your machine first:

```bash
cp .env.example .env
cp backend/src/config/.env.example backend/src/config/.env.local   # set JWT_SECRET
docker compose up -d postgres
(cd backend && npm install && npm run migration:run && npm run seed)
docker compose up --build
```

| Service | Address |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:3000 |
| Postgres | localhost:5432 |

If port 5432 is already used by another Postgres, set `POSTGRES_PORT=5433` in the root `.env`,
and run the migrate and seed step with `DB_PORT=5433`.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| User | `demo@example.com` | `password123` |
| Admin | `admin@example.com` | `admin12345` |

See [Log in](#log-in-demo-accounts) for what each account can do.

### Useful settings (`backend/src/config/.env.local`)

| Setting | Default | What it does |
|---|---|---|
| `KHALTI_SECRET_KEY` | *(empty)* | Your Khalti sandbox key from test-admin.khalti.com. Needed for Khalti payments |
| `PAYMENT_NPR_PER_USD` | `1` | Prices are USD; gateways charge NPR. `1` charges a $10 ticket as Rs 10 |
| `PUBLIC_API_URL` | `http://localhost:3000` | This API as the browser reaches it. eSewa/Khalti send the user back here |
| `FRONTEND_URL` | `http://localhost:5173` | Where the user lands after paying |
| `JWT_EXPIRES_IN_SECONDS` | `3600` | How long a login lasts (1 hour) |
| `REGISTER_AS_ADMIN` | `false` | If `true`, new accounts become admins. Only for local experiments; keep it `false` |

---

## API

| Method | Path | Who can call it | What it does |
|---|---|---|---|
| POST | `/auth/register` | anyone | Create an account and get a token |
| POST | `/auth/login` | anyone | Log in and get a token |
| GET | `/tiers` | anyone | List tiers with price and tickets left |
| GET | `/tiers/:id` | anyone | One tier |
| POST | `/tiers` | admin | Add a tier |
| PATCH | `/tiers/:id` | admin | Change a tier's name, price or stock |
| POST | `/bookings` | logged-in user | Book tickets. Needs an `Idempotency-Key` header |
| GET | `/bookings?page=1&limit=10` | logged-in user | Your own bookings, newest first, one page at a time |
| GET | `/bookings/:id` | logged-in user | One of your own bookings |

Logged-in requests send the token as `Authorization: Bearer <token>`.

**Try it with curl:**

```bash
# log in and keep the token
TOKEN=$(curl -s localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"password123"}' | jq -r .accessToken)

# book 2 GA tickets
curl -s localhost:3000/bookings -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -H "Idempotency-Key: $(uuidgen)" \
  -d '{"tierId":3,"quantity":2,"paymentMethod":"esewa"}'
```

**Try it in Swagger** at http://localhost:3000/docs:

1. Open `POST /auth/login`, click **Try it out**, and log in with a demo account.
2. Copy the `accessToken` from the response.
3. Click **Authorize** (top right), paste the token and confirm.
4. Now you can call any endpoint, for example `POST /bookings` or `GET /bookings`.

### Login and roles

The assignment says auth is not needed and users can be faked. I still added a small login because:

- Without it, anyone could send a fake user ID and see or create bookings for someone else.
- With it, the user ID comes from a signed token (JWT), so the server knows who is asking.

How it works:

- After login, the server gives a token that is valid for 1 hour. The frontend keeps it in `localStorage`
  and logs the user out when it expires.
- The token says whether the user is a **user** or an **admin**.
- Only admins can add or change tiers. A normal user gets `403 Forbidden`.
- A user can only see their own bookings. Someone else's booking returns `404 Not Found`.
- The role is never taken from the request, so nobody can make themselves an admin.

---

## How a booking works

A booking happens in three short steps:

```
POST /bookings  { tierId, quantity, paymentMethod }  + Idempotency-Key header

  Step 0  Was this key used before?    yes -> return that booking, stop here
  Step 1  Reserve the tickets          take tickets from stock, save booking as PENDING
  Step 2  Start payment at the gateway no database lock is held during this step
          -> response is PENDING with `payment`: where the browser must go
  Step 3  User pays on eSewa/Khalti    gateway redirects the browser to /payments/...
  Step 4  Verify and finish            we ask the gateway server-to-server:
                                       paid       -> CONFIRMED
                                       not paid   -> FAILED, tickets go back to stock
```

**Why three steps instead of one?**
Payment is slow. If the database kept the tier locked while waiting for payment,
every other buyer of that tier would have to wait too. So we reserve quickly (a few milliseconds),
unlock, then take payment. The `PENDING` status marks a booking that is reserved but not yet paid.

### Booking statuses

| Status | Meaning |
|---|---|
| `pending` | Tickets are reserved, payment is not finished yet |
| `confirmed` | Paid. The tickets are yours |
| `failed` | Payment failed. The tickets went back to stock |
| `expired` | Not paid within 15 minutes (gateway confirmed it was not paid). The tickets went back to stock |

A failed payment still returns HTTP `201`, with `status: "failed"`. The booking exists and has a result,
so the frontend always handles one kind of response.

### Bookings stuck in `pending`

A user can close the tab on the payment page, or the server can crash before the gateway redirects back.
A background job runs **every minute**. For each `pending` booking older than **15 minutes** it asks the
gateway: paid after all -> `confirmed`; not paid -> `expired` and the tickets go back. While the gateway
still says "in progress" the booking is left alone, up to a hard limit of **90 minutes**.
Every change is guarded by `status = 'pending'`, so the job, a callback and a page reload can race safely.

---

## Payments (eSewa and Khalti sandbox)

Both wallets work by redirect: we never see the user's wallet login.

| | eSewa (ePay v2) | Khalti (KPG-2) |
|---|---|---|
| Start | The browser POSTs a form signed with HMAC-SHA256 | The API calls `POST /epayment/initiate/` and gets a `payment_url` |
| Back to us | `GET /payments/esewa/success?data=<base64 JSON>` (signature checked) | `GET /payments/khalti/return?pidx=...` |
| Verify | `GET /api/epay/transaction/status/` must say `COMPLETE` | `POST /epayment/lookup/` must say `Completed` |
| Amount unit | rupees | paisa (Rs 10 minimum) |

The redirect's own `status` is never trusted. Only the server-to-server check confirms a booking,
and only if the paid amount matches the booking.

**Setup**

- eSewa: nothing to do. The public UAT merchant (`EPAYTEST`) is the default.
- Khalti: sign up as a merchant at https://test-admin.khalti.com (login OTP in sandbox: `987654`),
  copy the `live_secret_key`, and set `KHALTI_SECRET_KEY` in `backend/src/config/.env.local`.

**Test wallets** (sandbox only, published by the gateways)

| Gateway | ID | Password / MPIN | OTP |
|---|---|---|---|
| eSewa | `9806800001` to `9806800005` | password `Nepal@123`, MPIN `1122` | `123456` |
| Khalti | `9800000000` to `9800000005` | MPIN `1111` | `987654` |

The e2e tests replace both gateways with a fake, so they never call the sandboxes.

---

## How double-booking is prevented

### The main idea: one safe SQL statement

Reserving tickets is a single SQL statement:

```sql
UPDATE tiers
SET    available = available - :quantity
WHERE  id = :tierId
  AND  available >= :quantity      -- only if enough tickets are left
RETURNING price_cents
```

What happens when two people try to buy the last ticket at the same moment:

1. Postgres lets only **one** of them change the tier row at a time (it locks the row).
2. The first one takes the ticket. `available` becomes 0.
3. The second one waits. When it gets its turn, Postgres **checks the `WHERE` again with the new value**.
   `0 >= 1` is false, so nothing changes.
4. The second buyer gets `409 Conflict: Not enough tickets available`.

So stock can never go below zero, and two people can never get the same ticket.
This works with Postgres' normal settings. No special isolation level or extra lock is needed.

### Extra safety nets

| Protection | What it stops |
|---|---|
| The conditional `UPDATE` above | The main protection: no overselling |
| A database rule `CHECK (available >= 0)` | Even a bug in the code cannot make stock negative |
| Stock change and booking insert in one transaction | If saving the booking fails, the stock change is undone too |
| Price read from the locked row | The amount charged always matches the price at the moment of booking |

### Each status change happens only once

Moving a booking out of `pending` is also guarded:

```sql
UPDATE bookings SET status = 'failed'
WHERE id = :id AND status = 'pending'
```

Tickets go back to stock **only if this changed one row**. So if the expiry job already expired a booking,
a late payment failure does not return the same tickets a second time.

### Idempotency: the same request twice gives one booking

Networks fail. A user may double-click, or the browser may retry after a timeout.
To stop this from creating two bookings, every `POST /bookings` must send an **`Idempotency-Key`** header:
a random ID made once per checkout attempt.

- The key is saved with the booking, and the database allows each key **only once** (unique index).
- Same key, same request: you get the **original booking** back. No second charge, no second reservation.
- Same key, different request (for example a different tier): `422` error, because that is a client bug.
- Two copies of the same request arriving at the exact same time: the database lets one save and rejects the other.
  The rejected one undoes its stock change and returns the winner's booking.
- If the copy arrives while the first one is still paying, it gets the booking as `pending`.
  The frontend then checks `GET /bookings/:id` every 1.5 seconds until it is finished.

### Comments in the code

The reasoning above is also written as comments next to the code, mainly in
`backend/src/modules/bookings/bookings.service.ts` and `booking-cleanup.job.ts`.

---

## Tests

```bash
cd backend
npm test            # unit tests, no database needed
npm run test:e2e    # end-to-end tests against a real Postgres (uses .env.local)
```

The end-to-end tests run the real API against a real database. Each test makes its own tier
(and removes it afterwards), so the demo data is not touched.

| What is tested | Expected result |
|---|---|
| 20 people book at the same time, only 5 tickets left | exactly 5 succeed, 15 get `409`, stock ends at 0 |
| 10 requests for 3 tickets each, 10 tickets left | exactly 3 succeed, stock never goes negative |
| 5 copies of one request with the same key, at the same time | one booking, stock reduced once |
| Retry later with the same key | the original booking comes back |
| Same key with a different request | `422` |
| `Idempotency-Key` missing or too short (needs 8–100 characters) | `400` |
| Payment fails | booking is `failed`, tickets go back |
| Many failed payments at the same time | stock is returned exactly once per booking |
| No token, wrong token, wrong password | `401` |
| Normal user tries to add or change a tier | `403`. An admin succeeds |
| Reading someone else's booking | `404` |
| My bookings list | only your own, newest first, paging works, bad page values give `400` |

Last run: 17 of 17 end-to-end tests and 10 of 10 unit tests passed.

---

## Scaling, availability and speed

The assignment asks to **describe** these, not build them. Nothing in this section is implemented.

### What we expect

- **1,000,000 users a day**, up to **50,000 online at the same time**.
- Most traffic is people **looking** at tickets (`GET /tiers`). If each online user makes about one request
  every 10 seconds, that is about **5,000 requests per second**.
- Bookings are fewer, but come in bursts when tickets go on sale: maybe a few hundred to a few thousand per second.
- The stock is only **3 numbers** (one row per tier). The hard part is not the amount of data;
  it is many people trying to change the same row at the same time.

### Availability: 99.99% uptime

99.99% means the system may be down for only about **52 minutes per year**. How the design gets there:

- **Many API servers.** The API keeps no memory between requests (the login token carries the user,
  idempotency keys live in the database). So any server can answer any request. Run at least 3 servers in
  different data centres (availability zones) behind a load balancer. If one dies, the others carry on.
  Deploy new versions one server at a time.
- **A standby database.** The database is the one part that cannot simply be copied. Use managed Postgres
  (for example AWS RDS or Aurora) with a live standby copy in another zone. If the main database fails,
  the standby takes over in about 30–60 seconds. Keep automatic backups that can restore to any point in time.
- **Browsing keeps working during a short outage.** The ticket list is served from a cache (CDN),
  so people can still see tickets even if the database is briefly down. Only booking needs the database.
- **Safe retries.** Because of idempotency keys, the app and the load balancer can retry a booking
  during a failover without creating a second booking.
- **Protect against slow partners.** Put timeouts and a circuit breaker around the payment provider,
  so a slow provider cannot tie up all API servers.
- **Other countries.** The frontend is static files served from a CDN close to each user.
  All bookings still go to **one main region**, because the ticket count must be exact everywhere.
  A copy of the database in a second region is kept for disasters.

### Scale: 1 million users a day, 50,000 at once

- **Cache the ticket list.** Serve `GET /tiers` from a CDN with a 1–5 second cache. Most of the 50,000 users
  are then answered by the CDN and never reach the database. The "tickets left" number may be 1–2 seconds old,
  but that is fine: the real check happens in the database when someone books.
- **Add API servers as needed.** The API does little work per request. The limit is database connections,
  so put a connection pooler (PgBouncer) in front of Postgres.
- **Busy rows.** All GA bookings change the same row, one at a time. Each change takes a few milliseconds,
  so one tier can handle a few hundred bookings per second. If that is not enough, from simplest to hardest:
  1. **"Sold out" shortcut:** once a tier is sold out, remember it in a cache and answer `409` straight away,
     without asking the database.
  2. **Waiting room:** let users into the booking page only as fast as the database can serve them.
     This is fairer and cheaper than 50,000 people hitting one row.
  3. **Split the stock:** store a tier's stock in several rows (for example 10 rows of 100 instead of 1 row of 1000).
     More bookings can happen at once, but "sold out" needs checking across all rows.
  4. **Redis counter in front:** use Redis to quickly let requests in or turn them away, with Postgres still
     deciding the final result. Fastest, but now two systems must agree on the stock.
- **Read-only copies of the database** for pages that do not need the latest stock, like booking history and admin views.

### Speed: booking in under 500 ms (p95)

p95 < 500 ms means 95 out of 100 booking requests must finish in under half a second.

- The database part of a booking is one `UPDATE` and one `INSERT`: a few milliseconds.
- The lock is held only for that short moment, because payment happens **after** the lock is released.
- Keep the API servers and the database in the same region, and reuse database connections.
- **The real risk is payment.** Starting a payment is one short gateway call, which fits. A gateway can take
  several seconds. In production, `POST /bookings` would answer right after reserving
  (status `pending`), and the final result would come later through polling or a webhook.
  The statuses (`pending` → `confirmed` / `failed` / `expired`) and the frontend polling already support this.
- Prove it with a load test and good monitoring (next section).

### Load testing and monitoring (plan)

**Not built yet.** This is how I would check the 50,000-users and p95 < 500 ms goals.
Four open-source tools, each with one job:

| Tool | Its job | In this project |
|---|---|---|
| **k6** | Creates fake traffic | Simulates thousands of users browsing tiers and booking at the same time |
| **Prometheus** | Collects numbers over time (metrics) | Request count, response times, errors, database connections, `pending` bookings |
| **Tempo** | Stores traces: the path of one request, step by step | Shows where a slow booking spent its time: waiting for the lock, the SQL, or the payment |
| **Grafana** | Dashboards on top of all of them | One screen with k6 results, Prometheus metrics and Tempo traces side by side |

**How they connect**

```
k6 (fake users) ──HTTP──▶ API ──SQL──▶ Postgres
      │                    │              │
      │ test results       │ metrics      │ metrics (postgres_exporter)
      ▼                    ▼              ▼
             Prometheus  ◀───────────────┘
                   │
API ──traces (OpenTelemetry)──▶ Tempo
                   │              │
                   ▼              ▼
                 Grafana  (dashboards + alerts)
```

What would be added to the code:

- **Metrics:** a `/metrics` endpoint on the API (for example with `prom-client`) for Prometheus to read.
  Useful numbers: request time per route, number of `201` / `409` / `5xx` answers, and bookings by status.
- **Database metrics:** `postgres_exporter` next to Postgres, to see connections in use and time spent waiting for locks.
- **Traces:** OpenTelemetry in the NestJS app. Every request gets a trace with a span for each step
  (reserve, payment, finish), sent to Tempo. A slow request in Grafana links straight to its trace.

**Example k6 test:** an on-sale rush where everyone tries to book GA.

```js
// load/booking-rush.js   run with: k6 run load/booking-rush.js
import http from 'k6/http';
import { check } from 'k6';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
  stages: [
    { duration: '1m', target: 5000 },  // ramp up to 5,000 users
    { duration: '3m', target: 5000 },  // stay there
    { duration: '1m', target: 0 },     // ramp down
  ],
  thresholds: {
    'http_req_duration{name:book}': ['p(95)<500'], // the goal: p95 under 500 ms
    'http_req_failed{name:book}': ['rate<0.01'],   // under 1% real errors (409 sold out is expected, not an error)
  },
};

const API = __ENV.API_URL || 'http://localhost:3000';
const TOKEN = __ENV.TOKEN; // a token from POST /auth/login

export default function () {
  http.get(`${API}/tiers`, { tags: { name: 'tiers' } });

  const res = http.post(
    `${API}/bookings`,
    JSON.stringify({ tierId: 3, quantity: 1, paymentMethod: 'esewa' }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
        'Idempotency-Key': uuidv4(), // new key per booking attempt
      },
      tags: { name: 'book' },
      responseCallback: http.expectedStatuses(201, 409), // 409 = sold out, that's fine
    },
  );
  check(res, { 'booked or sold out': (r) => r.status === 201 || r.status === 409 });
}
```

k6 can send its results to Prometheus (`k6 run -o experimental-prometheus-rw ...`), so the fake traffic
and the server's own numbers show up on the same Grafana dashboard.

**Tests to run**

| Test | What it shows |
|---|---|
| **Browsing load:** 50,000 users only reading `GET /tiers` | The cache and API servers can handle normal traffic |
| **On-sale rush:** thousands booking one tier at once | p95 stays under 500 ms on the busiest row. After the test, tickets sold + tickets left = starting stock (no overselling) |
| **Slow gateway:** make the fake test gateway take 2–3 seconds | The lock is not held during payment, so other bookings stay fast |
| **Long run (soak):** medium traffic for 1–2 hours | No memory leaks, no growing number of `pending` bookings |

**What to watch in Grafana, and when to alert**

| Signal | Alert when |
|---|---|
| p95 of `POST /bookings` | Above 500 ms for 5 minutes |
| `5xx` errors | Above 1% of requests |
| Database connections in use | Above 80% of the pool |
| Time waiting for row locks | Rising steadily (a hot tier row) |
| Bookings in `pending` | Growing (payment slow or the expiry job not running) |

---

## Trade-offs and decisions

| I chose | Instead of | Why |
|---|---|---|
| One conditional `UPDATE ... WHERE available >= quantity` | `SELECT ... FOR UPDATE` then `UPDATE`, optimistic locking, `SERIALIZABLE`, or Redis | One step, correct with Postgres' normal settings, no retry loops. Optimistic locking retries a lot on a busy row. Redis is faster but becomes a second source of truth |
| Reserve → pay → confirm, with a `pending` status | Keeping the database locked during payment, or charging first | Short locks keep bookings fast and don't block other buyers. The cost: a job to expire stuck bookings, and a rare "paid but expired" case |
| A stock **count** per tier | One database row per seat | The assignment sells a number of tickets per tier, with no seat map. A count is simpler and faster |
| Postgres | NoSQL or in-memory | Bookings need transactions, rules (`CHECK`) and unique keys. The data is small and related |
| Idempotency key stored in the bookings table (unique) | Redis with an expiry time | Saved in the same transaction as the booking, so there is no gap between "key saved" and "booking saved". The cost: old keys are never deleted |
| Money in whole cents, USD only | Decimals or many currencies | No rounding errors. The assignment asks for USD only |
| Times stored with time zone (`timestamptz`) | Plain `timestamp` | Users are worldwide, so times must be clear. The UI shows each user their local time |
| Database changes through migrations | Letting the ORM change tables automatically | Changes are reviewed and repeatable, and nothing is dropped by accident |
| Expiry job inside the API (`@nestjs/schedule`) | A separate worker or `pg_cron` | Simplest. With many API servers each one runs the job, which is safe (it only touches `pending` rows) but repeated work |
| Simple JWT login with demo accounts | Fake user ID in a header | Bookings belong to a real, verified user. No user management screens |
| Failed payment returns `201` with `status: failed` | An error code | The booking exists and has a result, so the client handles one kind of response |
| Offset paging for "My bookings" (`page`, `limit`) | Cursor paging | Simple, and one user has few bookings. Sorted by date and then ID, so no row shows twice or goes missing |

---

## What is missing

- **Refunds:** if a payment succeeds after its booking already expired, the booking stays `expired`
  and the server logs a warning saying a refund is needed. A real system would refund automatically.
- **Docker** does not run the migration and seed by itself (see the run steps).
- **No rate limiting.** No load test and no metrics or tracing yet (the plan is in [Load testing and monitoring](#load-testing-and-monitoring-plan)).
- **Ticket counts are not live.** The home page refreshes them after your own booking,
  but does not show other people's bookings until you book or reload.
- The frontend has no automated tests.
