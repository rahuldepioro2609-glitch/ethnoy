-- NGO Revenue Orders & 1:1 Sidebar Promo/Monetization Ads (additive, idempotent, re-runnable).
-- Backed by least-privilege grants in databaseGrantsMigration.sql.

CREATE TABLE IF NOT EXISTS ngo_sidebar_promo_ads (
  id text PRIMARY KEY,
  badge text NOT NULL,
  tag text NOT NULL CHECK (tag IN ('NEW LAUNCH', 'MONETIZATION AD')),
  title text NOT NULL,
  subtitle text NOT NULL,
  cta_label text NOT NULL,
  target_section_id text NOT NULL DEFAULT 'institute-eltnoy-services',
  external_url text,
  image_url text,
  gradient text NOT NULL DEFAULT 'from-violet-600 via-indigo-600 to-blue-700',
  accent_cls text NOT NULL DEFAULT 'bg-amber-300 text-slate-950',
  sponsor_name text NOT NULL DEFAULT '',
  monthly_rate_inr integer NOT NULL DEFAULT 0 CHECK (monthly_rate_inr >= 0),
  display_order integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT TRUE,
  clicks_count integer NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ngo_sidebar_promo_ads_active_order
  ON ngo_sidebar_promo_ads (is_active, display_order ASC, created_at DESC);

CREATE TABLE IF NOT EXISTS ngo_revenue_orders (
  id text PRIMARY KEY,
  institute_user_id text NOT NULL,
  institute_code text NOT NULL DEFAULT '',
  institute_name text NOT NULL DEFAULT '',
  module text NOT NULL CHECK (module IN ('ai_mentor', 'paid_reports', 'cloud_storage', 'marketing_services', 'services_store', 'utility_tools')),
  item_title text NOT NULL,
  billing_cycle text NOT NULL DEFAULT 'one_time',
  amount_inr integer NOT NULL DEFAULT 0 CHECK (amount_inr >= 0),
  utr_number text NOT NULL DEFAULT '',
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'approved', 'completed', 'rejected')),
  admin_notes text NOT NULL DEFAULT '',
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ngo_revenue_orders_status_created
  ON ngo_revenue_orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ngo_revenue_orders_institute_created
  ON ngo_revenue_orders (institute_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ngo_revenue_orders_module
  ON ngo_revenue_orders (module, created_at DESC);

-- Idempotent branding cleanup: replace any legacy "ELTNOY Pvt Ltd" / "ELTNOY Technology Pvt Ltd"
-- strings persisted in existing NGO, School, Academy, or Institute websites with "ELTNOY Technology".
DO $$
BEGIN
  IF to_regclass('public.website_content') IS NOT NULL THEN
    UPDATE website_content
       SET draft_json = regexp_replace(
             draft_json::text,
             'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)',
             'ELTNOY Technology',
             'gi'
           )::jsonb,
           updated_at = NOW()
     WHERE draft_json::text ~* 'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)';

    UPDATE website_content
       SET published_json = regexp_replace(
             published_json::text,
             'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)',
             'ELTNOY Technology',
             'gi'
           )::jsonb,
           updated_at = NOW()
     WHERE published_json IS NOT NULL
       AND published_json::text ~* 'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)';
  END IF;

  IF to_regclass('public.institute_websites') IS NOT NULL THEN
    UPDATE institute_websites
       SET tagline = regexp_replace(tagline, 'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)', 'ELTNOY Technology', 'gi'),
           about = regexp_replace(about, 'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)', 'ELTNOY Technology', 'gi'),
           updated_at = NOW()
     WHERE tagline ~* 'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)'
        OR about ~* 'ELTNOY(\s+Technology)?\s+(Pvt\.?\s*Ltd\.?|Private\s+Limited)';
  END IF;
END $$;
