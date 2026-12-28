-- BalaTalent.ai Phase 014: Adult-Only (18+) Job & Placement Board Foundation
-- ADR-002: Strict 18+ age-gate enforced at both service and database constraint layers.
-- ADR-003: Additive, idempotent, zero sequences, zero DELETE grants, least-privilege column UPDATE.
-- ADR-004: Internal postings only; external job-board connectors stay disabled behind feature flags.

CREATE TABLE IF NOT EXISTS balatalent_job_postings (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  institution_id text REFERENCES users(id),
  title text NOT NULL,
  organization_name text NOT NULL,
  job_type text NOT NULL
    CHECK (job_type IN ('full_time', 'internship', 'apprenticeship', 'contract')),
  work_mode text NOT NULL
    CHECK (work_mode IN ('onsite', 'remote', 'hybrid')),
  location text NOT NULL DEFAULT '',
  description text NOT NULL,
  required_skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  stipend_or_salary_label text NOT NULL DEFAULT '',
  application_deadline date,
  source_kind text NOT NULL DEFAULT 'internal'
    CHECK (source_kind IN ('internal')),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'closed', 'archived')),
  adult_only boolean NOT NULL DEFAULT true
    CHECK (adult_only = true),
  published_at timestamptz,
  closed_at timestamptz,
  removed_at timestamptz,
  created_by_user_id text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_balatalent_job_postings_status_published
  ON balatalent_job_postings (status, published_at DESC)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_balatalent_job_postings_institution
  ON balatalent_job_postings (institution_id, updated_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_job_applications (
  id text PRIMARY KEY,
  posting_id text NOT NULL REFERENCES balatalent_job_postings(id),
  user_id text NOT NULL REFERENCES users(id),
  institution_id text REFERENCES users(id),
  age_band_snapshot text NOT NULL
    CHECK (age_band_snapshot = 'adult_18_plus'),
  cover_note text NOT NULL DEFAULT '',
  portfolio_ref text,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'shortlisted', 'rejected', 'withdrawn', 'offered')),
  reviewer_note text NOT NULL DEFAULT '',
  reviewed_by_user_id text REFERENCES users(id),
  reviewed_at timestamptz,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (posting_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_balatalent_job_applications_posting
  ON balatalent_job_applications (posting_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_balatalent_job_applications_user
  ON balatalent_job_applications (user_id, submitted_at DESC);
