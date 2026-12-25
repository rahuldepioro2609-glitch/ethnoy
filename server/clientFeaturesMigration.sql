-- Client Features Migration:
-- 1. Single-use Form-Fee Coupons (cash / offline Paytm -> fee NIL, separate from Institute Subscriptions)
-- 2. Application fee & watermarked PDF email metadata on applications
-- 3. Organization-type website templates (school, ngo, hospital, institute), custom domain mapping,
--    and ₹20,000 ELTNOY Technology white-label branding removal on institute_websites.
-- Additive and idempotent: safe to re-run inside runMigrations().

CREATE TABLE IF NOT EXISTS form_fee_coupons (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  discount_type text NOT NULL DEFAULT 'full_waiver' CHECK (discount_type IN ('full_waiver')),
  payment_channel text NOT NULL CHECK (payment_channel IN ('cash', 'paytm_offline', 'upi_offline', 'bank_transfer', 'other')),
  exam_code text,
  issued_to_name text,
  issued_to_email text,
  note text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'revoked')),
  expires_at timestamptz,
  redeemed_at timestamptz,
  redeemed_by_user_id text REFERENCES users(id) ON DELETE SET NULL,
  redeemed_application_id text REFERENCES applications(id) ON DELETE SET NULL,
  created_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_form_fee_coupons_status
  ON form_fee_coupons (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_form_fee_coupons_exam
  ON form_fee_coupons (exam_code) WHERE exam_code IS NOT NULL;

ALTER TABLE applications ADD COLUMN IF NOT EXISTS coupon_code text;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS fee_status text NOT NULL DEFAULT 'standard';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS fee_payable_paise bigint NOT NULL DEFAULT 0;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS receipt_emailed_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'applications_fee_status_check') THEN
    ALTER TABLE applications ADD CONSTRAINT applications_fee_status_check
      CHECK (fee_status IN ('standard', 'waived_nil', 'paid'));
  END IF;
END $$;

ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS site_template text NOT NULL DEFAULT 'institute';
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS custom_domain text;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS custom_domain_status text NOT NULL DEFAULT 'none';
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS custom_domain_fee_paise bigint NOT NULL DEFAULT 150000;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS custom_domain_utr text;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS branding_removed boolean NOT NULL DEFAULT false;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS branding_removal_status text NOT NULL DEFAULT 'none';
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS branding_removal_fee_paise bigint NOT NULL DEFAULT 2000000;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS branding_removal_utr text;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS branding_removal_payer_name text;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS branding_removal_payment_date date;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS branding_removal_note text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institute_websites_site_template_check') THEN
    ALTER TABLE institute_websites ADD CONSTRAINT institute_websites_site_template_check
      CHECK (site_template IN ('school', 'ngo', 'hospital', 'institute'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institute_websites_custom_domain_status_check') THEN
    ALTER TABLE institute_websites ADD CONSTRAINT institute_websites_custom_domain_status_check
      CHECK (custom_domain_status IN ('none', 'requested', 'active', 'rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institute_websites_branding_removal_status_check') THEN
    ALTER TABLE institute_websites ADD CONSTRAINT institute_websites_branding_removal_status_check
      CHECK (branding_removal_status IN ('none', 'pending_verification', 'approved', 'rejected'));
  END IF;
END $$;
