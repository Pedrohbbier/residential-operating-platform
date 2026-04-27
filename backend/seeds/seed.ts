import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config();

import { AppDataSource } from '../src/config/database';

/**
 * Seed script — populates a single property with 15 residents covering a mix of
 * lease situations (delinquency, no renewal offer, MTM, healthy renewals).
 *
 * Lease dates are anchored to 2025-01-02 so calculating with that asOfDate
 * produces a stable demo scenario.
 */

async function seed(): Promise<void> {
  await AppDataSource.initialize();
  const query = AppDataSource.query.bind(AppDataSource);

  console.log('Seeding database…');

  await query(`
    DO $$
    DECLARE
      prop_id  UUID;
      ut_id    UUID;
      res_id   UUID;
      lease_id UUID;
    BEGIN

      -- ── Property ───────────────────────────────────────────────────────────
      INSERT INTO properties (name, address, city, state, zip_code, status)
      VALUES ('Park Meadows Apartments', '123 Main St', 'Denver', 'CO', '80206', 'active')
      ON CONFLICT (name) DO NOTHING;

      SELECT id INTO prop_id FROM properties WHERE name = 'Park Meadows Apartments';

      -- ── Unit type ──────────────────────────────────────────────────────────
      INSERT INTO unit_types (property_id, name, bedrooms, bathrooms, square_footage)
      VALUES (prop_id, '1BR/1BA', 1, 1, 700)
      ON CONFLICT (property_id, name) DO NOTHING;

      SELECT id INTO ut_id FROM unit_types WHERE property_id = prop_id AND name = '1BR/1BA';

      -- ── 20 units ───────────────────────────────────────────────────────────
      FOR i IN 1..20 LOOP
        INSERT INTO units (property_id, unit_type_id, unit_number, floor, status)
        VALUES (prop_id, ut_id, (100 + i)::text, FLOOR(i::float / 10)::int + 1, 'occupied')
        ON CONFLICT (property_id, unit_number) DO NOTHING;
      END LOOP;

      -- ── Unit pricing (market_rent = 1600; effective 2025-01-01 so the
      --    asOfDate = 2025-01-02 query finds the row) ──────────────────────
      FOR i IN 1..20 LOOP
        INSERT INTO unit_pricing (unit_id, base_rent, market_rent, effective_date)
        SELECT id, 1600, 1600, '2025-01-01'
        FROM units WHERE property_id = prop_id AND unit_number = (100 + i)::text
        ON CONFLICT (unit_id, effective_date) DO NOTHING;
      END LOOP;

      -- ══════════════════════════════════════════════════════════════════════
      -- HIGH-RISK RESIDENTS (4)
      -- ══════════════════════════════════════════════════════════════════════

      -- ── 1. Jane Doe — HIGH (score 85) ─────────────────────────────────────
      --    45d to expiry, no delinquency, no renewal offer, rent < market (14%
      --    below 1600 but < 15% threshold → rentGrowthAboveMarket = false)
      --    score = 65 (days) + 0 + 20 (no offer) = 85
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'jane.doe@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Jane', 'Doe', 'jane.doe@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '101';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'jane.doe@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-01-16', '2025-02-16', 1400, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '101';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1400, '2024-07-15'),
          (prop_id, res_id, 'payment', 'rent', 1400, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1400, '2024-09-15'),
          (prop_id, res_id, 'payment', 'rent', 1400, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1400, '2024-11-15'),
          (prop_id, res_id, 'payment', 'rent', 1400, '2024-12-15');
      END IF;

      -- ── 2. Carlos Rivera — HIGH (score 100, capped) ───────────────────────
      --    30d to expiry, delinquent (charge with no payment in Dec 2024),
      --    no renewal offer.  score = 75 + 25 + 20 = 120 → cap 100
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'carlos.rivera@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Carlos', 'Rivera', 'carlos.rivera@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '105';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'carlos.rivera@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-03-01', '2025-02-01', 1550, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '105';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        -- Unmatched charge = delinquent
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'charge', 'rent', 1550, '2024-12-15');
      END IF;

      -- ── 3. Dave Clark — HIGH (score 100, capped) ──────────────────────────
      --    35d to expiry, delinquent (unmatched charge Nov 2024), no offer.
      --    score = 65 + 25 + 20 = 110 → cap 100
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'dave.clark@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Dave', 'Clark', 'dave.clark@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '107';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'dave.clark@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-02-06', '2025-02-06', 1500, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '107';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'charge', 'rent', 1500, '2024-11-15');
      END IF;

      -- ── 4. Eva Martinez — HIGH (score 95) ────────────────────────────────
      --    20d to expiry, no delinquency, no renewal offer.
      --    score = 75 + 0 + 20 = 95
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'eva.martinez@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Eva', 'Martinez', 'eva.martinez@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '108';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'eva.martinez@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-01-22', '2025-01-22', 1550, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '108';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-07-15'),
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-09-15'),
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-11-15'),
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-12-15');
      END IF;

      -- ══════════════════════════════════════════════════════════════════════
      -- MEDIUM-RISK RESIDENTS (4)
      -- ══════════════════════════════════════════════════════════════════════

      -- ── 5. John Smith — MEDIUM (score 65) ────────────────────────────────
      --    60d to expiry, delinquent (missed Dec 2024 payment), no offer.
      --    score = 20 + 25 + 20 = 65
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'john.smith@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'John', 'Smith', 'john.smith@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '102';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'john.smith@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-03-03', '2025-03-03', 1500, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '102';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        -- 5 matched charge+payment pairs + 1 unmatched charge (Dec) = 1 missed payment
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'charge',  'rent', 1500, '2024-07-15'),
          (prop_id, res_id, 'payment', 'rent', 1500, '2024-07-15'),
          (prop_id, res_id, 'charge',  'rent', 1500, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1500, '2024-08-15'),
          (prop_id, res_id, 'charge',  'rent', 1500, '2024-09-15'),
          (prop_id, res_id, 'payment', 'rent', 1500, '2024-09-15'),
          (prop_id, res_id, 'charge',  'rent', 1500, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1500, '2024-10-15'),
          (prop_id, res_id, 'charge',  'rent', 1500, '2024-11-15'),
          (prop_id, res_id, 'payment', 'rent', 1500, '2024-11-15'),
          (prop_id, res_id, 'charge',  'rent', 1500, '2024-12-15'); -- no matching payment → delinquent
      END IF;

      -- ── 6. Bob Williams — MEDIUM (score 65) ──────────────────────────────
      --    Month-to-month, no delinquency, no renewal offer.
      --    score = 45 (MTM) + 0 + 20 = 65
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'bob.williams@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Bob', 'Williams', 'bob.williams@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '104';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'bob.williams@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-12-01', '2025-02-01', 1450, 'month_to_month', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '104';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1450, '2024-07-15'),
          (prop_id, res_id, 'payment', 'rent', 1450, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1450, '2024-09-15'),
          (prop_id, res_id, 'payment', 'rent', 1450, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1450, '2024-11-15'),
          (prop_id, res_id, 'payment', 'rent', 1450, '2024-12-15');
      END IF;

      -- ── 7. Sarah Lee — MEDIUM (score 40) ─────────────────────────────────
      --    74d to expiry, no delinquency, no renewal offer.
      --    Actual rent (1800) > market (1600) so rentGrowthAboveMarket = false.
      --    score = 20 + 0 + 20 = 40  (boundary of MEDIUM)
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'sarah.lee@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Sarah', 'Lee', 'sarah.lee@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '106';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'sarah.lee@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-04-03', '2025-03-17', 1800, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '106';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1800, '2024-07-15'),
          (prop_id, res_id, 'payment', 'rent', 1800, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1800, '2024-09-15'),
          (prop_id, res_id, 'payment', 'rent', 1800, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1800, '2024-11-15'),
          (prop_id, res_id, 'payment', 'rent', 1800, '2024-12-15');
      END IF;

      -- ── 8. Frank Brown — MEDIUM (score 65) ───────────────────────────────
      --    90d to expiry, delinquent (unmatched charge Dec 2024), no offer.
      --    score = 20 + 25 + 20 = 65
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'frank.brown@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Frank', 'Brown', 'frank.brown@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '109';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'frank.brown@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-04-02', '2025-04-02', 1600, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '109';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'charge', 'rent', 1600, '2024-12-15');
      END IF;

      -- ══════════════════════════════════════════════════════════════════════
      -- LOW-RISK RESIDENTS (7)
      -- ══════════════════════════════════════════════════════════════════════

      -- ── 9. Alice Johnson — LOW (score 20) ─────────────────────────────────
      --    180d to expiry, no delinquency, renewal offer already sent.
      --    score = 20 (days) + 0 + 0 (has offer) = 20
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'alice.johnson@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Alice', 'Johnson', 'alice.johnson@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '103';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'alice.johnson@example.com';

      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-07-01', '2025-07-01', 1600, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '103';
      END IF;
      SELECT l.id INTO lease_id FROM leases l WHERE l.resident_id = res_id AND l.status = 'active' LIMIT 1;

      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-07-15'),
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-09-15'),
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-11-15'),
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-12-15');
      END IF;

      IF NOT EXISTS (SELECT 1 FROM renewal_offers WHERE resident_id = res_id) THEN
        INSERT INTO renewal_offers (property_id, resident_id, lease_id, renewal_start_date, renewal_end_date, proposed_rent, status)
        VALUES (prop_id, res_id, lease_id, '2025-07-01', '2026-07-01', 1650, 'pending');
      END IF;

      -- ── 10–15. LOW-risk residents (score 0) ──────────────────────────────
      --    Lease ends 2026-06-01 → 515 days from asOfDate → urgency = 0
      --    All have renewal offers and perfect payment history.

      -- 10. Grace Kim
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'grace.kim@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Grace', 'Kim', 'grace.kim@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '110';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'grace.kim@example.com';
      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-06-01', '2026-06-01', 1650, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '110';
      END IF;
      SELECT l.id INTO lease_id FROM leases l WHERE l.resident_id = res_id AND l.status = 'active' LIMIT 1;
      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1650, '2024-07-15'), (prop_id, res_id, 'payment', 'rent', 1650, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1650, '2024-09-15'), (prop_id, res_id, 'payment', 'rent', 1650, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1650, '2024-11-15'), (prop_id, res_id, 'payment', 'rent', 1650, '2024-12-15');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM renewal_offers WHERE resident_id = res_id) THEN
        INSERT INTO renewal_offers (property_id, resident_id, lease_id, renewal_start_date, renewal_end_date, proposed_rent, status)
        VALUES (prop_id, res_id, lease_id, '2026-06-01', '2027-06-01', 1700, 'pending');
      END IF;

      -- 11. Henry Wilson
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'henry.wilson@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Henry', 'Wilson', 'henry.wilson@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '111';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'henry.wilson@example.com';
      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-06-01', '2026-06-01', 1600, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '111';
      END IF;
      SELECT l.id INTO lease_id FROM leases l WHERE l.resident_id = res_id AND l.status = 'active' LIMIT 1;
      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-07-15'), (prop_id, res_id, 'payment', 'rent', 1600, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-09-15'), (prop_id, res_id, 'payment', 'rent', 1600, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1600, '2024-11-15'), (prop_id, res_id, 'payment', 'rent', 1600, '2024-12-15');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM renewal_offers WHERE resident_id = res_id) THEN
        INSERT INTO renewal_offers (property_id, resident_id, lease_id, renewal_start_date, renewal_end_date, proposed_rent, status)
        VALUES (prop_id, res_id, lease_id, '2026-06-01', '2027-06-01', 1650, 'pending');
      END IF;

      -- 12. Isabella Moore
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'isabella.moore@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Isabella', 'Moore', 'isabella.moore@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '112';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'isabella.moore@example.com';
      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-06-01', '2026-06-01', 1550, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '112';
      END IF;
      SELECT l.id INTO lease_id FROM leases l WHERE l.resident_id = res_id AND l.status = 'active' LIMIT 1;
      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-07-15'), (prop_id, res_id, 'payment', 'rent', 1550, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-09-15'), (prop_id, res_id, 'payment', 'rent', 1550, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1550, '2024-11-15'), (prop_id, res_id, 'payment', 'rent', 1550, '2024-12-15');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM renewal_offers WHERE resident_id = res_id) THEN
        INSERT INTO renewal_offers (property_id, resident_id, lease_id, renewal_start_date, renewal_end_date, proposed_rent, status)
        VALUES (prop_id, res_id, lease_id, '2026-06-01', '2027-06-01', 1600, 'pending');
      END IF;

      -- 13. James Taylor
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'james.taylor@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'James', 'Taylor', 'james.taylor@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '113';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'james.taylor@example.com';
      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-06-01', '2026-06-01', 1700, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '113';
      END IF;
      SELECT l.id INTO lease_id FROM leases l WHERE l.resident_id = res_id AND l.status = 'active' LIMIT 1;
      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1700, '2024-07-15'), (prop_id, res_id, 'payment', 'rent', 1700, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1700, '2024-09-15'), (prop_id, res_id, 'payment', 'rent', 1700, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1700, '2024-11-15'), (prop_id, res_id, 'payment', 'rent', 1700, '2024-12-15');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM renewal_offers WHERE resident_id = res_id) THEN
        INSERT INTO renewal_offers (property_id, resident_id, lease_id, renewal_start_date, renewal_end_date, proposed_rent, status)
        VALUES (prop_id, res_id, lease_id, '2026-06-01', '2027-06-01', 1750, 'pending');
      END IF;

      -- 14. Karen Anderson
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'karen.anderson@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Karen', 'Anderson', 'karen.anderson@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '114';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'karen.anderson@example.com';
      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-06-01', '2026-06-01', 1625, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '114';
      END IF;
      SELECT l.id INTO lease_id FROM leases l WHERE l.resident_id = res_id AND l.status = 'active' LIMIT 1;
      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1625, '2024-07-15'), (prop_id, res_id, 'payment', 'rent', 1625, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1625, '2024-09-15'), (prop_id, res_id, 'payment', 'rent', 1625, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1625, '2024-11-15'), (prop_id, res_id, 'payment', 'rent', 1625, '2024-12-15');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM renewal_offers WHERE resident_id = res_id) THEN
        INSERT INTO renewal_offers (property_id, resident_id, lease_id, renewal_start_date, renewal_end_date, proposed_rent, status)
        VALUES (prop_id, res_id, lease_id, '2026-06-01', '2027-06-01', 1675, 'pending');
      END IF;

      -- 15. Leo Thomas
      IF NOT EXISTS (SELECT 1 FROM residents WHERE property_id = prop_id AND email = 'leo.thomas@example.com') THEN
        INSERT INTO residents (property_id, unit_id, first_name, last_name, email, status)
        SELECT prop_id, id, 'Leo', 'Thomas', 'leo.thomas@example.com', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '115';
      END IF;
      SELECT r.id INTO res_id FROM residents r WHERE r.property_id = prop_id AND r.email = 'leo.thomas@example.com';
      IF NOT EXISTS (SELECT 1 FROM leases WHERE resident_id = res_id AND status = 'active') THEN
        INSERT INTO leases (property_id, resident_id, unit_id, lease_start_date, lease_end_date, monthly_rent, lease_type, status)
        SELECT prop_id, res_id, id, '2024-06-01', '2026-06-01', 1675, 'fixed', 'active'
        FROM units WHERE property_id = prop_id AND unit_number = '115';
      END IF;
      SELECT l.id INTO lease_id FROM leases l WHERE l.resident_id = res_id AND l.status = 'active' LIMIT 1;
      IF NOT EXISTS (SELECT 1 FROM resident_ledger WHERE resident_id = res_id) THEN
        INSERT INTO resident_ledger (property_id, resident_id, transaction_type, charge_code, amount, transaction_date) VALUES
          (prop_id, res_id, 'payment', 'rent', 1675, '2024-07-15'), (prop_id, res_id, 'payment', 'rent', 1675, '2024-08-15'),
          (prop_id, res_id, 'payment', 'rent', 1675, '2024-09-15'), (prop_id, res_id, 'payment', 'rent', 1675, '2024-10-15'),
          (prop_id, res_id, 'payment', 'rent', 1675, '2024-11-15'), (prop_id, res_id, 'payment', 'rent', 1675, '2024-12-15');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM renewal_offers WHERE resident_id = res_id) THEN
        INSERT INTO renewal_offers (property_id, resident_id, lease_id, renewal_start_date, renewal_end_date, proposed_rent, status)
        VALUES (prop_id, res_id, lease_id, '2026-06-01', '2027-06-01', 1725, 'pending');
      END IF;

    END $$;
  `);

  const [{ id: propertyId, name }] = await query<{ id: string; name: string }[]>(
    `SELECT id, name FROM properties WHERE name = 'Park Meadows Apartments'`
  );

  console.log('✓ Seed data inserted successfully');
  console.log('');
  console.log('  Property:', name);
  console.log(`  Property ID: ${propertyId}`);
  console.log('');
  console.log('  Risk profiles (asOfDate = 2025-01-02):');
  console.log('    HIGH   — Jane Doe (85), Carlos Rivera (100), Dave Clark (100), Eva Martinez (95)');
  console.log('    MEDIUM — John Smith (65), Bob Williams (65), Sarah Lee (40), Frank Brown (65)');
  console.log('    LOW    — Alice Johnson (20), Grace Kim (0), Henry Wilson (0),');
  console.log('             Isabella Moore (0), James Taylor (0), Karen Anderson (0), Leo Thomas (0)');
  console.log('');
  console.log('  Trigger a calculation:');
  console.log(`    curl -X POST http://localhost:3000/api/v1/properties/${propertyId}/renewal-risk/calculate \\`);
  console.log(`         -H "Content-Type: application/json" \\`);
  console.log(`         -d '{"asOfDate":"2025-01-02"}'`);
  console.log('');
  console.log('  Dashboard:');
  console.log(`    http://localhost:5173/properties/${propertyId}/renewal-risk`);

  await AppDataSource.destroy();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
