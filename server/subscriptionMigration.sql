-- ELTNOY Subscription & Payments Module (12 tables)
-- Additive and idempotent: safe to re-run inside runMigrations().

CREATE TABLE IF NOT EXISTS subscription_packages (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  validity_years integer NOT NULL CHECK (validity_years > 0),
  base_fee_paise bigint NOT NULL CHECK (base_fee_paise >= 0),
  badge_text text,
  benefit_highlight text,
  future_service_discount_percent integer NOT NULL DEFAULT 0 CHECK (future_service_discount_percent BETWEEN 0 AND 100),
  is_highlighted boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  updated_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_settings (
  id text PRIMARY KEY,
  upi_id text NOT NULL,
  upi_payee_name text NOT NULL DEFAULT 'ELTNOY',
  gst_rate_bps integer NOT NULL DEFAULT 1800 CHECK (gst_rate_bps BETWEEN 0 AND 10000),
  domain_renewal_fee_paise bigint NOT NULL DEFAULT 90000 CHECK (domain_renewal_fee_paise >= 0),
  max_receipt_bytes integer NOT NULL DEFAULT 2097152 CHECK (max_receipt_bytes > 0),
  updated_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS service_pricing (
  id text PRIMARY KEY,
  service_code text NOT NULL UNIQUE,
  service_name text NOT NULL,
  category text NOT NULL CHECK (category IN ('form_filling', 'conduct')),
  pricing_mode text NOT NULL CHECK (pricing_mode IN ('percentage_plus_gst', 'flat_inr', 'free')),
  percentage_bps integer CHECK (percentage_bps IS NULL OR (percentage_bps >= 0 AND percentage_bps <= 10000)),
  flat_amount_paise bigint CHECK (flat_amount_paise IS NULL OR flat_amount_paise >= 0),
  gst_applicable boolean NOT NULL DEFAULT true,
  display_label text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS institute_subscriptions (
  id text PRIMARY KEY,
  institute_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  package_id text NOT NULL REFERENCES subscription_packages(id),
  package_code text NOT NULL,
  package_name text NOT NULL,
  validity_years integer NOT NULL CHECK (validity_years > 0),
  status text NOT NULL CHECK (status IN ('not_submitted', 'pending_verification', 'active', 'rejected', 'resubmission_required', 'expired')),
  starts_at timestamptz,
  expires_at timestamptz,
  latest_payment_id text,
  verified_by text REFERENCES users(id),
  verified_at timestamptz,
  future_service_discount_percent integer NOT NULL DEFAULT 0 CHECK (future_service_discount_percent BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_institute_subscriptions_status
  ON institute_subscriptions (status, expires_at);

CREATE TABLE IF NOT EXISTS subscription_payments (
  id text PRIMARY KEY,
  payment_reference text NOT NULL UNIQUE,
  invoice_number text NOT NULL UNIQUE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id text NOT NULL REFERENCES subscription_packages(id),
  package_code text NOT NULL,
  package_name text NOT NULL,
  validity_years integer NOT NULL CHECK (validity_years > 0),
  base_fee_paise bigint NOT NULL CHECK (base_fee_paise >= 0),
  gst_rate_bps integer NOT NULL CHECK (gst_rate_bps BETWEEN 0 AND 10000),
  gst_amount_paise bigint NOT NULL CHECK (gst_amount_paise >= 0),
  expected_total_paise bigint NOT NULL CHECK (expected_total_paise >= 0),
  submitted_amount_paise bigint NOT NULL CHECK (submitted_amount_paise > 0),
  utr_number text NOT NULL,
  utr_normalized text NOT NULL,
  payment_date date NOT NULL,
  payer_name text NOT NULL,
  upi_id_used text NOT NULL,
  payment_type text NOT NULL DEFAULT 'initial' CHECK (payment_type IN ('initial', 'renewal', 'resubmission')),
  status text NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'verified', 'rejected', 'resubmission_required')),
  admin_note text,
  rejection_reason text,
  verified_by text REFERENCES users(id),
  verified_at timestamptz,
  submitted_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_institute
  ON subscription_payments (institute_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_status
  ON subscription_payments (status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_payments_active_utr
  ON subscription_payments (utr_normalized)
  WHERE status IN ('pending_verification', 'verified');

CREATE TABLE IF NOT EXISTS payment_receipts (
  id text PRIMARY KEY,
  payment_id text NOT NULL REFERENCES subscription_payments(id) ON DELETE CASCADE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_key text NOT NULL,
  original_filename text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  sha256 text NOT NULL,
  uploaded_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_payment
  ON payment_receipts (payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_verifications (
  id text PRIMARY KEY,
  payment_id text NOT NULL REFERENCES subscription_payments(id) ON DELETE CASCADE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('verified', 'rejected', 'resubmission_required')),
  reason text,
  admin_note text,
  utr_checked text NOT NULL,
  amount_verified_paise bigint NOT NULL CHECK (amount_verified_paise >= 0),
  decided_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_verifications_payment
  ON payment_verifications (payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id text PRIMARY KEY,
  payment_id text NOT NULL UNIQUE REFERENCES subscription_payments(id) ON DELETE CASCADE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_ref text NOT NULL UNIQUE,
  utr_number text NOT NULL,
  base_fee_paise bigint NOT NULL CHECK (base_fee_paise >= 0),
  gst_amount_paise bigint NOT NULL CHECK (gst_amount_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  currency text NOT NULL DEFAULT 'INR',
  payment_method text NOT NULL DEFAULT 'UPI',
  recorded_by text NOT NULL REFERENCES users(id),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_institute
  ON payment_transactions (institute_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS payment_audit_logs (
  id text PRIMARY KEY,
  payment_id text REFERENCES subscription_payments(id) ON DELETE SET NULL,
  institute_id text REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  actor_id text REFERENCES users(id),
  actor_role text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_audit_logs_created
  ON payment_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_audit_logs_payment
  ON payment_audit_logs (payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS subscription_renewals (
  id text PRIMARY KEY,
  subscription_id text NOT NULL REFERENCES institute_subscriptions(id) ON DELETE CASCADE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_id text NOT NULL REFERENCES subscription_payments(id) ON DELETE CASCADE,
  package_id text NOT NULL REFERENCES subscription_packages(id),
  previous_expires_at timestamptz,
  new_starts_at timestamptz NOT NULL,
  new_expires_at timestamptz NOT NULL,
  approved_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_renewals_institute
  ON subscription_renewals (institute_id, created_at DESC);

CREATE TABLE IF NOT EXISTS domain_renewals (
  id text PRIMARY KEY,
  institute_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  domain_label text,
  first_year_free_until timestamptz NOT NULL,
  next_renewal_due_at timestamptz NOT NULL,
  annual_fee_paise bigint NOT NULL DEFAULT 90000 CHECK (annual_fee_paise >= 0),
  status text NOT NULL DEFAULT 'first_year_included' CHECK (status IN ('first_year_included', 'renewal_due', 'renewed', 'overdue', 'waived')),
  last_renewed_at timestamptz,
  notes text,
  updated_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS institute_homepage_listings (
  id text PRIMARY KEY,
  institute_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  is_eligible boolean NOT NULL DEFAULT false,
  is_approved boolean NOT NULL DEFAULT true,
  is_visible boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 100,
  tagline_override text,
  approved_by text REFERENCES users(id),
  approved_at timestamptz,
  updated_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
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
