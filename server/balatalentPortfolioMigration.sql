-- BalaTalent.ai Phase 018: Verified Skill Portfolio & Public Credential Verification Foundation.
-- Additive, idempotent, zero sequences, zero DELETE grants (ADR-002 & ADR-003).
-- Must run after balatalentAssessmentBridgeMigration.sql and before databaseGrantsMigration.sql.

CREATE TABLE IF NOT EXISTS balatalent_portfolio_projects (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  institution_id text REFERENCES users(id),
  slug text NOT NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  tech_stack jsonb NOT NULL DEFAULT '[]'::jsonb,
  repo_url text,
  demo_url text,
  skill_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived')),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_balatalent_portfolio_projects_user
  ON balatalent_portfolio_projects (user_id, status, updated_at DESC)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_balatalent_portfolio_projects_featured
  ON balatalent_portfolio_projects (user_id, is_featured)
  WHERE status = 'active' AND removed_at IS NULL;

-- ADR-002: Public credential share tokens are strictly restricted to verified 18+ adult learners.
-- Runtime also re-verifies live balatalent_profiles.age_band = 'adult_18_plus' AND profile_visibility = 'public'
-- on every public verification lookup so revoking public visibility immediately hides the profile.
CREATE TABLE IF NOT EXISTS balatalent_credential_tokens (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  institution_id text REFERENCES users(id),
  credential_code text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT 'Public Portfolio & Skills',
  age_band_snapshot text NOT NULL
    CHECK (age_band_snapshot = 'adult_18_plus'),
  include_projects boolean NOT NULL DEFAULT true,
  include_verifications boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked')),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_balatalent_credential_tokens_user
  ON balatalent_credential_tokens (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_balatalent_credential_tokens_code
  ON balatalent_credential_tokens (credential_code)
  WHERE status = 'active';
