-- ELTNOY Subscription & Payments Module (12 tables)
-- Additive and idempotent: safe to re-run inside runMigrations().

CREATE TABLE IF NOT EXISTS subscription_packages (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  validity_years INTEGER NOT NULL CHECK (validity_years > 0),
  base_fee_paise BIGINT NOT NULL CHECK (base_fee_paise >= 0),
  badge_text TEXT,
  benefit_highlight TEXT,
  future_service_discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (future_service_discount_percent BETWEEN 0 AND 100),
  is_highlighted BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscription_settings (
  id TEXT PRIMARY KEY,
  upi_id TEXT NOT NULL,
  upi_payee_name TEXT NOT NULL DEFAULT 'ELTNOY',
  gst_rate_bps INTEGER NOT NULL DEFAULT 1800 CHECK (gst_rate_bps BETWEEN 0 AND 10000),
  domain_renewal_fee_paise BIGINT NOT NULL DEFAULT 90000 CHECK (domain_renewal_fee_paise >= 0),
  max_receipt_bytes INTEGER NOT NULL DEFAULT 2097152 CHECK (max_receipt_bytes > 0),
  updated_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_pricing (
  id TEXT PRIMARY KEY,
  service_code TEXT NOT NULL UNIQUE,
  service_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('form_filling', 'conduct')),
  pricing_mode TEXT NOT NULL CHECK (pricing_mode IN ('percentage_plus_gst', 'flat_inr', 'free')),
  percentage_bps INTEGER CHECK (percentage_bps IS NULL OR (percentage_bps >= 0 AND percentage_bps <= 10000)),
  flat_amount_paise BIGINT CHECK (flat_amount_paise IS NULL OR flat_amount_paise >= 0),
  gst_applicable BOOLEAN NOT NULL DEFAULT TRUE,
  display_label TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institute_subscriptions (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES subscription_packages(id),
  package_code TEXT NOT NULL,
  package_name TEXT NOT NULL,
  validity_years INTEGER NOT NULL CHECK (validity_years > 0),
  status TEXT NOT NULL CHECK (status IN ('not_submitted', 'pending_verification', 'active', 'rejected', 'resubmission_required', 'expired')),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  latest_payment_id TEXT,
  verified_by TEXT REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  future_service_discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (future_service_discount_percent BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_institute_subscriptions_status
  ON institute_subscriptions (status, expires_at);

CREATE TABLE IF NOT EXISTS subscription_payments (
  id TEXT PRIMARY KEY,
  payment_reference TEXT NOT NULL UNIQUE,
  invoice_number TEXT NOT NULL UNIQUE,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES subscription_packages(id),
  package_code TEXT NOT NULL,
  package_name TEXT NOT NULL,
  validity_years INTEGER NOT NULL CHECK (validity_years > 0),
  base_fee_paise BIGINT NOT NULL CHECK (base_fee_paise >= 0),
  gst_rate_bps INTEGER NOT NULL CHECK (gst_rate_bps BETWEEN 0 AND 10000),
  gst_amount_paise BIGINT NOT NULL CHECK (gst_amount_paise >= 0),
  expected_total_paise BIGINT NOT NULL CHECK (expected_total_paise >= 0),
  submitted_amount_paise BIGINT NOT NULL CHECK (submitted_amount_paise > 0),
  utr_number TEXT NOT NULL,
  utr_normalized TEXT NOT NULL,
  payment_date DATE NOT NULL,
  payer_name TEXT NOT NULL,
  upi_id_used TEXT NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'initial' CHECK (payment_type IN ('initial', 'renewal', 'resubmission')),
  status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'verified', 'rejected', 'resubmission_required')),
  admin_note TEXT,
  rejection_reason TEXT,
  verified_by TEXT REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  submitted_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_institute
  ON subscription_payments (institute_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_status
  ON subscription_payments (status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_payments_active_utr
  ON subscription_payments (utr_normalized)
  WHERE status IN ('pending_verification', 'verified');

CREATE TABLE IF NOT EXISTS payment_receipts (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES subscription_payments(id) ON DELETE CASCADE,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256 TEXT NOT NULL,
  uploaded_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_payment
  ON payment_receipts (payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_verifications (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES subscription_payments(id) ON DELETE CASCADE,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('verified', 'rejected', 'resubmission_required')),
  reason TEXT,
  admin_note TEXT,
  utr_checked TEXT NOT NULL,
  amount_verified_paise BIGINT NOT NULL CHECK (amount_verified_paise >= 0),
  decided_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_verifications_payment
  ON payment_verifications (payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL UNIQUE REFERENCES subscription_payments(id) ON DELETE CASCADE,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_ref TEXT NOT NULL UNIQUE,
  utr_number TEXT NOT NULL,
  base_fee_paise BIGINT NOT NULL CHECK (base_fee_paise >= 0),
  gst_amount_paise BIGINT NOT NULL CHECK (gst_amount_paise >= 0),
  total_paise BIGINT NOT NULL CHECK (total_paise >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL DEFAULT 'UPI',
  recorded_by TEXT NOT NULL REFERENCES users(id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_institute
  ON payment_transactions (institute_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS payment_audit_logs (
  id TEXT PRIMARY KEY,
  payment_id TEXT REFERENCES subscription_payments(id) ON DELETE SET NULL,
  institute_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  actor_id TEXT REFERENCES users(id),
  actor_role TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_audit_logs_created
  ON payment_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_audit_logs_payment
  ON payment_audit_logs (payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS subscription_renewals (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES institute_subscriptions(id) ON DELETE CASCADE,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_id TEXT NOT NULL REFERENCES subscription_payments(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES subscription_packages(id),
  previous_expires_at TIMESTAMPTZ,
  new_starts_at TIMESTAMPTZ NOT NULL,
  new_expires_at TIMESTAMPTZ NOT NULL,
  approved_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_renewals_institute
  ON subscription_renewals (institute_id, created_at DESC);

CREATE TABLE IF NOT EXISTS domain_renewals (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  domain_label TEXT,
  first_year_free_until TIMESTAMPTZ NOT NULL,
  next_renewal_due_at TIMESTAMPTZ NOT NULL,
  annual_fee_paise BIGINT NOT NULL DEFAULT 90000 CHECK (annual_fee_paise >= 0),
  status TEXT NOT NULL DEFAULT 'first_year_included' CHECK (status IN ('first_year_included', 'renewal_due', 'renewed', 'overdue', 'waived')),
  last_renewed_at TIMESTAMPTZ,
  notes TEXT,
  updated_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institute_homepage_listings (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  is_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  is_approved BOOLEAN NOT NULL DEFAULT TRUE,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 100,
  tagline_override TEXT,
  approved_by TEXT REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  updated_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_institute_homepage_listings_visible
  ON institute_homepage_listings (is_eligible, is_approved, is_visible, display_order);

-- Seed default configuration and packages (idempotent; preserves admin edits on re-run).
INSERT INTO subscription_settings (id, upi_id, upi_payee_name, gst_rate_bps, domain_renewal_fee_paise, max_receipt_bytes)
VALUES ('default', '8816876007@jio', 'ELTNOY', 1800, 90000, 2097152)
ON CONFLICT (id) DO NOTHING;

INSERT INTO subscription_packages (
  id, code, name, validity_years, base_fee_paise, badge_text, benefit_highlight,
  future_service_discount_percent, is_highlighted, is_active, display_order
)
VALUES
  ('pkg-2y', '2_year', '2 Year Registration', 2, 300000, NULL, NULL, 0, FALSE, TRUE, 1),
  ('pkg-5y', '5_year', '5 Year Registration', 5, 500000, NULL, NULL, 0, FALSE, TRUE, 2),
  ('pkg-15y', '15_year', '15 Year Registration', 15, 1000000, 'Best long-term value', '50% off future ELTNOY services', 50, TRUE, TRUE, 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO service_pricing (
  id, service_code, service_name, category, pricing_mode, percentage_bps, flat_amount_paise,
  gst_applicable, display_label, display_order, is_active
)
VALUES
  ('svc-job-app', 'job_application', 'Job Application', 'form_filling', 'percentage_plus_gst', 1200, NULL, TRUE, '12% + GST', 1, TRUE),
  ('svc-scholarship', 'scholarship', 'Scholarship', 'form_filling', 'percentage_plus_gst', 500, NULL, TRUE, '5% + GST', 2, TRUE),
  ('svc-admission', 'admission', 'Admission', 'form_filling', 'percentage_plus_gst', 500, NULL, TRUE, '5% + GST', 3, TRUE),
  ('svc-webinar-form', 'webinar_form', 'Webinar form', 'form_filling', 'percentage_plus_gst', 1200, NULL, TRUE, '12% + GST', 4, TRUE),
  ('svc-online-interview', 'online_interview', 'Online Interview', 'conduct', 'free', NULL, 0, FALSE, 'Currently Free', 5, TRUE),
  ('svc-webinar-conduct', 'webinar_conduct', 'Webinar conduct', 'conduct', 'flat_inr', NULL, 100000, FALSE, '₹1,000 per webinar', 6, TRUE)
ON CONFLICT (id) DO NOTHING;
