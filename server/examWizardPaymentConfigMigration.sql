-- ELTNOY Examination Wizard Progress & Super Admin UPI Payment Configuration Migration
-- Additive and idempotent: safe to re-run inside runMigrations().
-- Reuses existing institute_exams, subscription_settings, institute_verifications,
-- institute_registration_reviews, and payment_transactions tables without data loss.

-- 1. Extend Super Admin global payment configuration (subscription_settings)
ALTER TABLE subscription_settings
  ADD COLUMN IF NOT EXISTS payment_instructions text NOT NULL DEFAULT '';

ALTER TABLE subscription_settings
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE subscription_settings
  ADD COLUMN IF NOT EXISTS qr_image_url text;

-- 2. Super Admin payment configuration update history (append-only)
CREATE TABLE IF NOT EXISTS superadmin_payment_settings_history (
  id text PRIMARY KEY,
  settings_id text NOT NULL DEFAULT 'default' REFERENCES subscription_settings(id) ON DELETE CASCADE,
  upi_id text NOT NULL,
  upi_payee_name text NOT NULL,
  payment_instructions text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  gst_rate_bps integer NOT NULL DEFAULT 1800 CHECK (gst_rate_bps BETWEEN 0 AND 10000),
  domain_renewal_fee_paise bigint NOT NULL DEFAULT 90000 CHECK (domain_renewal_fee_paise >= 0),
  qr_image_url text,
  action text NOT NULL CHECK (action IN ('updated', 'activated', 'deactivated')),
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_superadmin_payment_settings_history_created
  ON superadmin_payment_settings_history (created_at DESC);

-- 3. Examination Wizard step-by-step completion progress (authoritative DB state)
CREATE TABLE IF NOT EXISTS examination_wizard_progress (
  exam_id text PRIMARY KEY REFERENCES institute_exams(id) ON DELETE CASCADE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  current_step text NOT NULL DEFAULT 'details'
    CHECK (current_step IN ('details', 'form', 'eligibility', 'setup', 'preview')),
  details_completed boolean NOT NULL DEFAULT false,
  form_completed boolean NOT NULL DEFAULT false,
  eligibility_completed boolean NOT NULL DEFAULT false,
  setup_completed boolean NOT NULL DEFAULT false,
  preview_completed boolean NOT NULL DEFAULT false,
  details_saved_at timestamptz,
  form_saved_at timestamptz,
  eligibility_saved_at timestamptz,
  setup_saved_at timestamptz,
  preview_saved_at timestamptz,
  last_validated_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_examination_wizard_progress_institute
  ON examination_wizard_progress (institute_id, updated_at DESC);
