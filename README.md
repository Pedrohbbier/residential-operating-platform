# Renewal Risk Detection System

A Residential Operating Platform (ROP) that identifies residents at risk of not renewing their leases.

## Quick Start (Docker — recommended)

Requires only Docker Desktop (or Docker Engine on Linux). **Do not run `npm install` on your host** — the containers handle everything. Verified on macOS (Intel/ARM), Linux (x64/ARM64), and Windows 10/11 with WSL2.

```bash
# 1. Start everything: db + mock RMS + backend + frontend
docker compose up -d --build

# 2. Seed the database (one-off run via the seed profile)
docker compose --profile seed run --rm seed
```

The seed script prints the **Property ID**. Open the dashboard at:

```
http://localhost:5173/properties/<propertyId>/renewal-risk
```

To follow logs:
```bash
docker compose logs -f backend frontend mock-rms
```

To stop:
```bash
docker compose down
```

To rebuild after code changes:
```bash
docker compose up -d --build
```

---

## Running Without Docker

Requires Node 20+, a running PostgreSQL 15+, and the `psql` client.

```bash
# Backend
cd backend
cp .env.example .env       # edit DATABASE_URL if needed
npm install
psql $DATABASE_URL < migrations/001_initial_schema.sql
npm run seed
npm run dev                # http://localhost:3000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev                # http://localhost:5173
```

### Hybrid (DB in Docker, app on host)

If you don't want to install PostgreSQL locally:

```bash
docker compose up -d db
docker compose exec -T db psql -U rop -d rop < backend/migrations/001_initial_schema.sql
# then run backend/frontend with npm as above
```

---

## API Reference

### Calculate Renewal Risk
```
POST /api/v1/properties/:propertyId/renewal-risk/calculate
Content-Type: application/json

{ "asOfDate": "2025-01-02" }
```

### Get Latest Scores (for dashboard)
```
GET /api/v1/properties/:propertyId/renewal-risk
```

### Trigger Renewal Event (webhook)
```
POST /api/v1/properties/:propertyId/renewal-risk/:residentId/trigger
Content-Type: application/json

{
  "riskScore": 85,
  "riskTier": "high",
  "daysToExpiry": 45,
  "signals": { ... }
}
```

---

## Testing Webhook Delivery

**Mock RMS (included in docker-compose):**
The `mock-rms` container listens on `:3001` and logs every received webhook.

---

## Webhook Authentication

Every webhook includes an `X-RMS-Signature` header:

```
X-RMS-Signature: sha256=<HMAC-SHA256(WEBHOOK_SECRET, JSON.stringify(payload))>
```

The RMS should verify this signature before processing the payload:

```javascript
const expected = 'sha256=' + crypto
  .createHmac('sha256', WEBHOOK_SECRET)
  .update(JSON.stringify(payload))
  .digest('hex');

if (req.headers['x-rms-signature'] !== expected) {
  return res.status(401).send('Invalid signature');
}
```

---

## Schema Design Decisions

### `renewal_risk_scores`
- **Why JSONB `signals_json`?** Snapshot of inputs at calculation time. Avoids re-querying to reproduce a score and allows future schema changes without breaking history.
- **Why `as_of_date` + unique constraint on `(resident_id, as_of_date)`?** Prevents duplicate batch runs for the same day (idempotent re-runs via `ON CONFLICT DO UPDATE`).
- **Why compound index `(property_id, calculated_at DESC)`?** The dashboard query filters by property and wants the latest run — this index makes it a single index scan.

---

## Risk Scoring Formula

Each signal contributes points directly to a 0–100 score (capped at 100):

| Signal | Max pts | When triggered |
|--------|---------|----------------|
| Days to expiry | 0–75 | MTM → 45 pts; expired/≤30d → 75; 31–45d → 65; 46–180d → 20; >180d → 0 |
| Payment delinquency | 25 | Any rent charge without matching payment in the last 6 months |
| No renewal offer | 20 | No pending/accepted offer in `renewal_offers` |
| Market rent gap | 15 | Market rent > 115% of actual monthly rent |

```
score = days_urgency + (delinquent ? 25 : 0) + (no_offer ? 20 : 0) + (market_above ? 15 : 0)
score = min(100, score)
```

**Tier thresholds:** High ≥ 70 | Medium 40–69 | Low < 40 (not shown in dashboard)

**Edge cases:**
- **Month-to-month:** 45-point urgency (medium — resident has not committed to leaving but has no fixed end date)
- **Expired lease (still `active` status):** Maximum urgency (75 pts)
- **No market rent data:** `rentGrowthAboveMarket = false`, market component = 0
- **Concurrent batch runs:** Upsert with `ON CONFLICT (resident_id, as_of_date)` is idempotent

**Lease status** is derived per resident at calculation time:
- `mtm` — month-to-month lease (no fixed end date)
- `expired` — lease end date is in the past relative to `asOfDate`
- `active` — lease end date is in the future relative to `asOfDate`

Returned alongside `daysToExpiry` in every flag and rendered by the dashboard as `MTM`, `Expired (Nd ago)`, or `Nd`.

**Seed scenario** (run `calculate` with `asOfDate = 2025-01-02`):

| Resident | Days | Delinq | No Offer | Score | Tier |
|----------|------|--------|----------|-------|------|
| Jane Doe | 45 → 65 | — | +20 | **85** | HIGH |
| Carlos Rivera | 30 → 75 | +25 | +20 | **100** | HIGH |
| Dave Clark | 35 → 65 | +25 | +20 | **100** | HIGH |
| Eva Martinez | 20 → 75 | — | +20 | **95** | HIGH |
| John Smith | 60 → 20 | +25 | +20 | **65** | MEDIUM |
| Bob Williams | MTM → 45 | — | +20 | **65** | MEDIUM |
| Sarah Lee | 74 → 20 | — | +20 | **40** | MEDIUM |
| Frank Brown | 90 → 20 | +25 | +20 | **65** | MEDIUM |
| Alice Johnson | 180 → 20 | — | — (has offer) | **20** | LOW |
| Grace–Leo (6) | >365 → 0 | — | — (has offer) | **0** | LOW |

### `webhook_delivery_state`
- **Why `UNIQUE(event_id)`?** This is the idempotency key. A second insert with the same `event_id` is blocked at the DB level.
- **Why partial index `(next_retry_at) WHERE status='pending'`?** The retry scheduler polls this index every 500ms. Only pending rows are relevant; the partial index stays small even with millions of delivered records.
- **Why `ON CONFLICT DO NOTHING` on insert?** Means the webhook service can safely retry creating a record without duplicating it.

### `webhook_dead_letter_queue`
- Simple audit table. The transaction in `moveToDLQ` atomically updates the parent row to `dlq` status and inserts the DLQ record — no inconsistent states.

---

## Project Structure

```
backend/
  src/
    config/       # TypeORM DataSource
    entities/     # TypeORM entity classes
    repositories/ # Data-access layer (raw SQL + TypeORM)
    services/     # Business logic (scoring + webhook delivery)
    controllers/  # Express request/response handlers
    routes/       # Route declarations
    middleware/   # Global error handler
    types/        # Shared enums + API/risk types
  migrations/     # SQL schema files
  seeds/          # Seed script (run via `docker compose --profile seed run --rm seed`)
  Dockerfile      # Multi-stage build → /dist
frontend/
  src/
    api/          # Typed fetch wrappers + enums
    components/   # RiskTable, RiskRow, RiskBadge
    pages/        # HomePage, RenewalRiskPage
  Dockerfile
docker-compose.yml
```
