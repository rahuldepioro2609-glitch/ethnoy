-- BalaTalent.ai Phase 003: Foundation Schema (ADR-002, ADR-003).
-- Additive, idempotent, re-runnable migration. Must run before databaseGrantsMigration.sql.
-- Enforces youth-safety invariants at the database layer (minor/unknown profiles locked private
-- and recruitment disabled) and provides a Postgres-backed async job queue (balatalent_jobs).

CREATE TABLE IF NOT EXISTS balatalent_profiles (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  age_band text NOT NULL DEFAULT 'unknown'
    CHECK (age_band IN ('unknown', 'minor_under_18', 'adult_18_plus')),
  date_of_birth date,
  guardian_consent_status text NOT NULL DEFAULT 'not_required'
    CHECK (guardian_consent_status IN ('not_required', 'pending', 'verified', 'revoked')),
  profile_visibility text NOT NULL DEFAULT 'private'
    CHECK (profile_visibility IN ('private', 'institution_only', 'public')),
  recruitment_enabled boolean NOT NULL DEFAULT false,
  headline text NOT NULL DEFAULT '' CHECK (char_length(headline) <= 200),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 2000),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (age_band = 'adult_18_plus' OR profile_visibility = 'private'),
  CHECK (age_band = 'adult_18_plus' OR recruitment_enabled = false)
);

CREATE INDEX IF NOT EXISTS balatalent_profiles_institution_idx
  ON balatalent_profiles(institution_id, updated_at DESC)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_profiles_visibility_idx
  ON balatalent_profiles(profile_visibility, age_band)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_consent_records (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  consent_type text NOT NULL
    CHECK (consent_type IN (
      'guardian_learning',
      'guardian_internship',
      'adult_recruitment',
      'public_portfolio',
      'ai_processing'
    )),
  decision text NOT NULL CHECK (decision IN ('granted', 'revoked', 'pending')),
  guardian_name text,
  guardian_contact text,
  policy_version text NOT NULL CHECK (char_length(btrim(policy_version)) BETWEEN 1 AND 64),
  evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  recorded_by_user_id text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_consent_records_user_idx
  ON balatalent_consent_records(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS balatalent_consent_records_type_idx
  ON balatalent_consent_records(user_id, consent_type, created_at DESC);

CREATE TABLE IF NOT EXISTS balatalent_jobs (
  id text PRIMARY KEY,
  job_type text NOT NULL CHECK (char_length(btrim(job_type)) BETWEEN 1 AND 120),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'cancelled')),
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  institution_id text REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key text,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_json jsonb,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 20),
  run_after timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  locked_by text,
  last_error text,
  completed_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_jobs_poll_idx
  ON balatalent_jobs(status, run_after ASC)
  WHERE removed_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_jobs_idempotency_idx
  ON balatalent_jobs(job_type, idempotency_key)
  WHERE idempotency_key IS NOT NULL AND removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_jobs_tenant_idx
  ON balatalent_jobs(institution_id, created_at DESC)
  WHERE removed_at IS NULL;
