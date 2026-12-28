-- ELTNOY Enterprise White-Label LMS — Student Portal (Additive Schema)
-- Phase 2/3 Foundation: multi-tenant white-label branding, academy banners,
-- syllabus management, certificates, notification reads, study streak activity,
-- live class reminders, and anti-abuse referral/reward/coupon tables.
--
-- Additive, idempotent, re-runnable migration (no transaction control; owned by server/migrate.ts).
-- Strictly soft-delete via removed_at (obeys least-privilege zero-DELETE policy in databaseGrantsMigration.sql).

CREATE TABLE IF NOT EXISTS lms_institution_branding (
  institute_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  institute_name text NOT NULL,
  short_name text NOT NULL DEFAULT '',
  tagline text NOT NULL DEFAULT 'Learn · Practice · Achieve',
  logo_url text,
  favicon_url text,
  building_image_url text,
  login_background_url text,
  primary_color text NOT NULL DEFAULT '#155EEF',
  navy_color text NOT NULL DEFAULT '#071B50',
  secondary_color text NOT NULL DEFAULT '#0B2A6F',
  accent_color text NOT NULL DEFAULT '#FACC15',
  background_color text NOT NULL DEFAULT '#F5F7FC',
  support_email text,
  support_phone text,
  website_url text,
  social_links_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  student_id_prefix text NOT NULL DEFAULT 'STU',
  student_id_format text NOT NULL DEFAULT '{PREFIX}{YY}{SEQ}',
  footer_text text,
  privacy_policy_url text,
  terms_url text,
  custom_domain text,
  certificate_template_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  report_card_template_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  rewards_enabled boolean NOT NULL DEFAULT false,
  referral_credit_inr integer NOT NULL DEFAULT 10 CHECK (referral_credit_inr >= 0 AND referral_credit_inr <= 500),
  coupon_threshold_credits integer NOT NULL DEFAULT 1000 CHECK (coupon_threshold_credits > 0),
  coupon_value_inr integer NOT NULL DEFAULT 500 CHECK (coupon_value_inr > 0),
  rewards_terms_text text,
  default_language text NOT NULL DEFAULT 'en' CHECK (default_language IN ('en', 'hi')),
  is_active boolean NOT NULL DEFAULT true,
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lms_institution_branding_custom_domain
  ON lms_institution_branding (lower(custom_domain))
  WHERE custom_domain IS NOT NULL AND is_active = true;

CREATE TABLE IF NOT EXISTS lms_portal_banners (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  highlights_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  cta_label text NOT NULL DEFAULT 'Enroll Now',
  cta_destination text NOT NULL DEFAULT '/portal/courses',
  desktop_image_url text,
  mobile_image_url text,
  display_priority integer NOT NULL DEFAULT 100,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  impressions_count integer NOT NULL DEFAULT 0 CHECK (impressions_count >= 0),
  clicks_count integer NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  removed_at timestamptz,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lms_portal_banners_inst_active
  ON lms_portal_banners (institute_id, display_priority ASC, created_at DESC)
  WHERE removed_at IS NULL AND is_active = true;

CREATE TABLE IF NOT EXISTS lms_syllabuses (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_or_class text NOT NULL,
  subject text NOT NULL,
  title text NOT NULL,
  academic_session text NOT NULL DEFAULT '',
  exam_pattern text NOT NULL DEFAULT '',
  marking_scheme text NOT NULL DEFAULT '',
  pdf_url text,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  removed_at timestamptz,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lms_syllabuses_inst
  ON lms_syllabuses (institute_id, exam_or_class, subject)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS lms_syllabus_topics (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  syllabus_id text NOT NULL REFERENCES lms_syllabuses(id) ON DELETE CASCADE,
  unit_name text NOT NULL DEFAULT 'Unit 1',
  chapter_name text NOT NULL DEFAULT '',
  topic_title text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  weightage_marks numeric(6,2),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lms_syllabus_topics_lookup
  ON lms_syllabus_topics (syllabus_id, sort_order ASC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS lms_syllabus_topic_progress (
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  topic_id text NOT NULL REFERENCES lms_syllabus_topics(id) ON DELETE CASCADE,
  completed boolean NOT NULL DEFAULT true,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institute_id, student_user_id, topic_id)
);

CREATE TABLE IF NOT EXISTS lms_certificate_templates (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  certificate_type text NOT NULL CHECK (certificate_type IN ('course_completion', 'participation', 'achievement', 'institute_issued')),
  layout_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  signatory_name text NOT NULL DEFAULT '',
  signatory_title text NOT NULL DEFAULT '',
  signature_url text,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lms_certificates (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  student_name text NOT NULL,
  student_code text NOT NULL DEFAULT '',
  certificate_number text NOT NULL UNIQUE,
  verify_token text NOT NULL UNIQUE,
  certificate_type text NOT NULL CHECK (certificate_type IN ('course_completion', 'participation', 'achievement', 'institute_issued')),
  course_or_achievement text NOT NULL,
  template_id text REFERENCES lms_certificate_templates(id) ON DELETE SET NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'reissued')),
  revoked_at timestamptz,
  revoke_reason text,
  reissued_from_id text REFERENCES lms_certificates(id) ON DELETE SET NULL,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lms_certificates_student
  ON lms_certificates (institute_id, student_user_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS lms_notification_reads (
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  notification_id text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institute_id, student_user_id, notification_id)
);

CREATE TABLE IF NOT EXISTS lms_live_class_reminders (
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  session_id text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institute_id, student_user_id, session_id)
);

CREATE TABLE IF NOT EXISTS lms_learning_activity (
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  activity_date date NOT NULL,
  minutes_spent integer NOT NULL DEFAULT 0 CHECK (minutes_spent >= 0),
  lessons_completed integer NOT NULL DEFAULT 0 CHECK (lessons_completed >= 0),
  tests_completed integer NOT NULL DEFAULT 0 CHECK (tests_completed >= 0),
  mcq_answered integer NOT NULL DEFAULT 0 CHECK (mcq_answered >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institute_id, student_user_id, activity_date)
);

CREATE INDEX IF NOT EXISTS idx_lms_learning_activity_student_date
  ON lms_learning_activity (institute_id, student_user_id, activity_date DESC);

CREATE TABLE IF NOT EXISTS lms_referral_codes (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  code text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, student_user_id)
);

CREATE TABLE IF NOT EXISTS lms_referrals (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referral_code text NOT NULL,
  referrer_student_id text NOT NULL,
  referred_student_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'eligible', 'credited', 'rejected', 'fraud_flagged')),
  credit_amount_inr integer NOT NULL DEFAULT 0 CHECK (credit_amount_inr >= 0),
  rejection_reason text,
  verified_at timestamptz,
  credited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, referred_student_id),
  CHECK (referrer_student_id <> referred_student_id)
);

CREATE INDEX IF NOT EXISTS idx_lms_referrals_referrer
  ON lms_referrals (institute_id, referrer_student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lms_reward_wallets (
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  available_credits integer NOT NULL DEFAULT 0 CHECK (available_credits >= 0),
  pending_credits integer NOT NULL DEFAULT 0 CHECK (pending_credits >= 0),
  redeemed_credits integer NOT NULL DEFAULT 0 CHECK (redeemed_credits >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institute_id, student_user_id)
);

CREATE TABLE IF NOT EXISTS lms_reward_transactions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  txn_type text NOT NULL CHECK (txn_type IN ('referral_credit', 'coupon_redemption', 'admin_adjustment', 'reversal')),
  credits_delta integer NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  referral_id text REFERENCES lms_referrals(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lms_reward_transactions_student
  ON lms_reward_transactions (institute_id, student_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lms_coupons (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  code text NOT NULL UNIQUE,
  discount_value_inr integer NOT NULL CHECK (discount_value_inr > 0),
  credits_cost integer NOT NULL CHECK (credits_cost > 0),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'used', 'expired', 'revoked')),
  expires_at timestamptz,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lms_coupon_redemptions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  coupon_id text NOT NULL REFERENCES lms_coupons(id) ON DELETE CASCADE,
  student_user_id text NOT NULL,
  order_ref text NOT NULL,
  discount_applied_inr integer NOT NULL CHECK (discount_applied_inr > 0),
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (coupon_id)
);
