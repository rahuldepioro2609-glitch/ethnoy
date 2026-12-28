-- BalaTalent.ai Career Intelligence Phase 03: Recruiter Profiles & Scoped Permissions.
-- ADR-003: Additive, idempotent, re-runnable, zero sequences, zero DELETE grants, soft-archive via removed_at.

CREATE TABLE IF NOT EXISTS balatalent_recruiter_profiles (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  company_name text NOT NULL CHECK (char_length(btrim(company_name)) BETWEEN 2 AND 160),
  company_domain text NOT NULL DEFAULT '' CHECK (char_length(company_domain) <= 160),
  company_website text NOT NULL DEFAULT '' CHECK (char_length(company_website) <= 300),
  industry text NOT NULL DEFAULT '' CHECK (char_length(industry) <= 120),
  headquarters_city text NOT NULL DEFAULT '' CHECK (char_length(headquarters_city) <= 120),
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'suspended')),
  verified_by_user_id text REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  allowed_posting_quota integer NOT NULL DEFAULT 5 CHECK (allowed_posting_quota BETWEEN 0 AND 500),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_recruiter_profiles_status_idx
  ON balatalent_recruiter_profiles(verification_status, updated_at DESC)
  WHERE removed_at IS NULL;
