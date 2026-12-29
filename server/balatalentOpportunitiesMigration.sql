-- BalaTalent.ai Career Intelligence Phase 03: External Opportunity Engine, Bookmarks & Sync Observability.
-- ADR-002: Strict 18+ adult_only and age_band_snapshot invariants enforced at the database layer.
-- ADR-003: Additive, idempotent, re-runnable, zero sequences, zero DELETE grants, soft-archive via removed_at.

CREATE TABLE IF NOT EXISTS balatalent_external_opportunities (
  id text PRIMARY KEY,
  provider text NOT NULL
    CHECK (provider IN ('adzuna', 'jooble', 'greenhouse', 'lever', 'remotive')),
  external_id text NOT NULL CHECK (char_length(btrim(external_id)) BETWEEN 1 AND 200),
  canonical_url text NOT NULL CHECK (char_length(btrim(canonical_url)) BETWEEN 10 AND 1000),
  dedupe_hash text NOT NULL UNIQUE CHECK (char_length(dedupe_hash) = 64),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 240),
  company_name text NOT NULL DEFAULT '' CHECK (char_length(company_name) <= 200),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 200),
  work_mode text NOT NULL DEFAULT 'onsite'
    CHECK (work_mode IN ('onsite', 'remote', 'hybrid')),
  opportunity_type text NOT NULL DEFAULT 'full_time'
    CHECK (opportunity_type IN (
      'full_time',
      'part_time',
      'internship',
      'apprenticeship',
      'contract',
      'freelance'
    )),
  salary_min integer CHECK (salary_min IS NULL OR salary_min >= 0),
  salary_max integer CHECK (salary_max IS NULL OR salary_max >= 0),
  salary_currency text NOT NULL DEFAULT 'INR' CHECK (char_length(salary_currency) BETWEEN 3 AND 8),
  salary_label text NOT NULL DEFAULT '' CHECK (char_length(salary_label) <= 120),
  required_skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  description_excerpt text NOT NULL DEFAULT '' CHECK (char_length(description_excerpt) <= 2500),
  posted_at timestamptz,
  expires_at timestamptz,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  adult_only boolean NOT NULL DEFAULT true CHECK (adult_only = true),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, external_id)
);

CREATE INDEX IF NOT EXISTS balatalent_ext_opps_active_idx
  ON balatalent_external_opportunities(is_active, posted_at DESC)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_ext_opps_provider_idx
  ON balatalent_external_opportunities(provider, last_synced_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_opportunity_bookmarks (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  age_band_snapshot text NOT NULL CHECK (age_band_snapshot = 'adult_18_plus'),
  source_type text NOT NULL CHECK (source_type IN ('internal', 'external')),
  internal_posting_id text REFERENCES balatalent_job_postings(id) ON DELETE SET NULL,
  external_opportunity_id text REFERENCES balatalent_external_opportunities(id) ON DELETE SET NULL,
  stage text NOT NULL DEFAULT 'saved'
    CHECK (stage IN ('saved', 'applied', 'interviewing', 'offer', 'rejected', 'dismissed')),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 1500),
  applied_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (source_type = 'internal' AND internal_posting_id IS NOT NULL AND external_opportunity_id IS NULL)
    OR (source_type = 'external' AND external_opportunity_id IS NOT NULL AND internal_posting_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_opp_bookmarks_internal_uniq
  ON balatalent_opportunity_bookmarks(user_id, internal_posting_id)
  WHERE internal_posting_id IS NOT NULL AND removed_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_opp_bookmarks_external_uniq
  ON balatalent_opportunity_bookmarks(user_id, external_opportunity_id)
  WHERE external_opportunity_id IS NOT NULL AND removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_opp_bookmarks_user_stage_idx
  ON balatalent_opportunity_bookmarks(user_id, stage, updated_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_provider_sync_runs (
  id text PRIMARY KEY,
  provider text NOT NULL
    CHECK (provider IN ('adzuna', 'jooble', 'greenhouse', 'lever', 'remotive')),
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'succeeded', 'failed', 'skipped')),
  query_summary text NOT NULL DEFAULT '' CHECK (char_length(query_summary) <= 240),
  fetched_count integer NOT NULL DEFAULT 0 CHECK (fetched_count >= 0),
  upserted_count integer NOT NULL DEFAULT 0 CHECK (upserted_count >= 0),
  expired_count integer NOT NULL DEFAULT 0 CHECK (expired_count >= 0),
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  error_message text CHECK (error_message IS NULL OR char_length(error_message) <= 1000),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS balatalent_provider_sync_runs_idx
  ON balatalent_provider_sync_runs(provider, started_at DESC);
