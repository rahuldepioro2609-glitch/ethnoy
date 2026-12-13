-- Explicit, idempotent migration for the Institute LMS Hub & server-verified
-- storage purchase payment lifecycle (Phase 1.2 / 1.3).
--
-- Execution semantics:
-- - Registered in server/migrate.ts immediately before databaseGrantsMigration.sql.
-- - Safe on a fresh database, safe on repeated runs, and safe when upgrading an
--   existing database where runtime DDL previously created these tables.
-- - Least-privilege application role grants (SELECT, INSERT, column-only UPDATE;
--   no DELETE) are enforced in server/databaseGrantsMigration.sql.
--
-- Rollback / Recovery procedure (non-production staging or pre-release recovery):
-- 1. Always take a pg_dump snapshot before applying schema migrations.
-- 2. Because this migration is purely additive, rolling back an unused staging
--    deployment requires only:
--      DROP TABLE IF EXISTS institute_lms_storage_webhook_events;
--      DROP TABLE IF EXISTS institute_lms_storage_orders;
--      DROP TABLE IF EXISTS institute_lms_hub;
-- 3. Never drop tables containing verified payment records in production; instead
--    restore from the pre-migration backup or apply a forward-fix migration.

CREATE TABLE IF NOT EXISTS institute_lms_hub (
  institute_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS institute_lms_storage_orders (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id text NOT NULL,
  plan_label text NOT NULL,
  added_gb integer NOT NULL CHECK (added_gb > 0),
  added_bytes bigint NOT NULL CHECK (added_bytes > 0),
  expected_amount_paise integer NOT NULL CHECK (expected_amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  gateway text NOT NULL CHECK (gateway IN ('razorpay', 'super_admin_utr')),
  status text NOT NULL CHECK (
    status IN (
      'initiated',
      'pending_payment',
      'payment_verified',
      'fulfilled',
      'failed',
      'refunded'
    )
  ),
  idempotency_key text,
  gateway_order_id text UNIQUE,
  gateway_payment_id text UNIQUE,
  utr_number text UNIQUE,
  payer_name text,
  verification_source text,
  failure_reason text,
  refund_reason text,
  verified_by text,
  verified_at timestamptz,
  fulfilled_at timestamptz,
  refunded_at timestamptz,
  expires_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_lms_storage_orders_institute_created
  ON institute_lms_storage_orders (institute_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lms_storage_orders_status_created
  ON institute_lms_storage_orders (status, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_lms_storage_webhook_events (
  event_id text PRIMARY KEY,
  event_type text NOT NULL,
  gateway_order_id text,
  gateway_payment_id text,
  payload_hash text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lms_storage_webhook_events_order
  ON institute_lms_storage_webhook_events (gateway_order_id);
