-- BalaTalent.ai Phase 009: Coding Challenge Bank & Practice Submissions Foundation (ADR-002, ADR-003).
-- Additive, idempotent, re-runnable migration. Must run before databaseGrantsMigration.sql.
-- Coding practice is always accessible to every verified learner regardless of age_band
-- (youth-safety invariant: learning & coding practice are strictly decoupled from recruitment).
-- Isolated code execution remains explicitly queued/adapter-gated until a dedicated sandbox host
-- is provisioned; submissions are never fabricated with synthetic pass/fail verdicts.

CREATE TABLE IF NOT EXISTS balatalent_coding_challenges (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  statement text NOT NULL CHECK (char_length(btrim(statement)) BETWEEN 10 AND 12000),
  difficulty text NOT NULL DEFAULT 'beginner'
    CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  allowed_languages jsonb NOT NULL DEFAULT '["python","javascript"]'::jsonb,
  starter_code_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  time_limit_ms integer NOT NULL DEFAULT 2000 CHECK (time_limit_ms BETWEEN 100 AND 30000),
  memory_limit_mb integer NOT NULL DEFAULT 256 CHECK (memory_limit_mb BETWEEN 32 AND 2048),
  skill_id text REFERENCES balatalent_skills(id) ON DELETE SET NULL,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  youth_safe boolean NOT NULL DEFAULT true,
  published_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_coding_challenges_catalog_idx
  ON balatalent_coding_challenges(status, difficulty)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_coding_challenges_institution_idx
  ON balatalent_coding_challenges(institution_id, status)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_challenge_test_cases (
  id text PRIMARY KEY,
  challenge_id text NOT NULL REFERENCES balatalent_coding_challenges(id) ON DELETE RESTRICT,
  position integer NOT NULL CHECK (position >= 1),
  input_text text NOT NULL DEFAULT '' CHECK (char_length(input_text) <= 16000),
  expected_output text NOT NULL DEFAULT '' CHECK (char_length(expected_output) <= 16000),
  is_sample boolean NOT NULL DEFAULT true,
  weight integer NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 100),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_challenge_test_cases_order_idx
  ON balatalent_challenge_test_cases(challenge_id, position)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_code_submissions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  challenge_id text NOT NULL REFERENCES balatalent_coding_challenges(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  language text NOT NULL
    CHECK (language IN ('python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'sql')),
  source_code text NOT NULL CHECK (char_length(source_code) BETWEEN 1 AND 65536),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'passed', 'failed', 'error', 'execution_unavailable')),
  execution_backend text NOT NULL DEFAULT 'pending_sandbox_provisioning'
    CHECK (char_length(btrim(execution_backend)) BETWEEN 1 AND 80),
  passed_cases integer NOT NULL DEFAULT 0 CHECK (passed_cases >= 0),
  total_cases integer NOT NULL DEFAULT 0 CHECK (total_cases >= 0),
  runtime_ms integer CHECK (runtime_ms IS NULL OR runtime_ms >= 0),
  result_summary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  job_id text REFERENCES balatalent_jobs(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_code_submissions_user_idx
  ON balatalent_code_submissions(user_id, challenge_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS balatalent_code_submissions_status_idx
  ON balatalent_code_submissions(status, submitted_at DESC);
