-- BalaTalent.ai Hybrid Job & Internship Search Engine — Phase 1 Schema.
-- Adds:
--   1. balatalent_opportunity_sources  (Central Opportunity Source Registry)
--   2. balatalent_discovery_jobs       (Durable Postgres retry queue & scheduled sync ledger)
--   3. balatalent_ai_usage_ledger      (Append-only AI processing cost & token tracker)
--   4. Widened provider/metadata columns on balatalent_external_opportunities & balatalent_provider_sync_runs
-- ADR-003: Additive, idempotent, re-runnable, zero sequences, zero DELETE grants, soft-archive via removed_at.

CREATE TABLE IF NOT EXISTS balatalent_opportunity_sources (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  domain text NOT NULL CHECK (char_length(btrim(domain)) BETWEEN 3 AND 200),
  source_type text NOT NULL
    CHECK (source_type IN (
      'ai_search',
      'company_crawl',
      'ats_board',
      'rss_xml_json',
      'aggregator_api',
      'government_feed',
      'direct_employer'
    )),
  provider_key text NOT NULL
    CHECK (provider_key IN (
      'adzuna',
      'jooble',
      'jsearch',
      'remotive',
      'greenhouse',
      'lever',
      'ashby',
      'recruitee',
      'smartrecruiters',
      'rss_xml',
      'json_feed',
      'schema_org',
      'company_crawl',
      'gov_feed',
      'gemini_grounding',
      'tavily',
      'exa',
      'brave_search',
      'direct_employer'
    )),
  permission_status text NOT NULL DEFAULT 'pending_review'
    CHECK (permission_status IN ('pending_review', 'authorized', 'paused', 'revoked')),
  licensing_conditions text NOT NULL DEFAULT '' CHECK (char_length(licensing_conditions) <= 1000),
  robots_policy text NOT NULL DEFAULT 'respect_strict'
    CHECK (robots_policy IN ('respect_strict', 'api_authorized', 'feed_public')),
  allow_playwright boolean NOT NULL DEFAULT false,
  sync_frequency_minutes integer NOT NULL DEFAULT 360 CHECK (sync_frequency_minutes BETWEEN 15 AND 10080),
  rate_limit_rpm integer NOT NULL DEFAULT 30 CHECK (rate_limit_rpm BETWEEN 1 AND 600),
  last_successful_fetch_at timestamptz,
  last_attempt_at timestamptz,
  health_status text NOT NULL DEFAULT 'unknown'
    CHECK (health_status IN ('healthy', 'degraded', 'failing', 'unknown')),
  consecutive_failures integer NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  last_error_message text CHECK (last_error_message IS NULL OR char_length(last_error_message) <= 1000),
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  enabled boolean NOT NULL DEFAULT false,
  created_by_user_id text REFERENCES users(id) ON DELETE SET NULL,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_opp_sources_provider_name_uniq
  ON balatalent_opportunity_sources(provider_key, lower(btrim(name)))
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_opp_sources_active_idx
  ON balatalent_opportunity_sources(source_type, permission_status, enabled)
  WHERE removed_at IS NULL;

-- Widen balatalent_external_opportunities provider check and add rich non-fabricated metadata columns.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'balatalent_external_opportunities_provider_check'
       AND conrelid = 'public.balatalent_external_opportunities'::regclass
  ) THEN
    ALTER TABLE balatalent_external_opportunities
      DROP CONSTRAINT balatalent_external_opportunities_provider_check;
  END IF;
END $$;

ALTER TABLE balatalent_external_opportunities
  ADD CONSTRAINT balatalent_external_opportunities_provider_check
  CHECK (provider IN (
    'adzuna',
    'jooble',
    'jsearch',
    'remotive',
    'greenhouse',
    'lever',
    'ashby',
    'recruitee',
    'smartrecruiters',
    'rss_xml',
    'json_feed',
    'schema_org',
    'company_crawl',
    'gov_feed',
    'gemini_grounding',
    'tavily',
    'exa',
    'brave_search'
  ));

ALTER TABLE balatalent_external_opportunities
  ADD COLUMN IF NOT EXISTS source_id text REFERENCES balatalent_opportunity_sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_type text
    CHECK (source_type IS NULL OR source_type IN (
      'ai_search',
      'company_crawl',
      'ats_board',
      'rss_xml_json',
      'aggregator_api',
      'government_feed',
      'direct_employer'
    )),
  ADD COLUMN IF NOT EXISTS source_url text
    CHECK (source_url IS NULL OR char_length(btrim(source_url)) BETWEEN 10 AND 1000),
  ADD COLUMN IF NOT EXISTS application_url text
    CHECK (application_url IS NULL OR char_length(btrim(application_url)) BETWEEN 10 AND 1000),
  ADD COLUMN IF NOT EXISTS qualification text
    CHECK (qualification IS NULL OR char_length(qualification) <= 400),
  ADD COLUMN IF NOT EXISTS experience_level text
    CHECK (experience_level IS NULL OR char_length(experience_level) <= 160),
  ADD COLUMN IF NOT EXISTS stipend_label text
    CHECK (stipend_label IS NULL OR char_length(stipend_label) <= 160),
  ADD COLUMN IF NOT EXISTS internship_duration text
    CHECK (internship_duration IS NULL OR char_length(internship_duration) <= 120),
  ADD COLUMN IF NOT EXISTS eligibility text
    CHECK (eligibility IS NULL OR char_length(eligibility) <= 500),
  ADD COLUMN IF NOT EXISTS ai_classified_at timestamptz,
  ADD COLUMN IF NOT EXISTS duplicate_of_id text REFERENCES balatalent_external_opportunities(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS raw_metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS balatalent_ext_opps_source_idx
  ON balatalent_external_opportunities(source_id, last_synced_at DESC)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_ext_opps_unclassified_idx
  ON balatalent_external_opportunities(created_at DESC)
  WHERE removed_at IS NULL AND is_active = true AND ai_classified_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_ext_opps_duplicate_idx
  ON balatalent_external_opportunities(duplicate_of_id)
  WHERE duplicate_of_id IS NOT NULL AND removed_at IS NULL;

-- Widen balatalent_provider_sync_runs provider check and add source/duplicate/retry telemetry.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'balatalent_provider_sync_runs_provider_check'
       AND conrelid = 'public.balatalent_provider_sync_runs'::regclass
  ) THEN
    ALTER TABLE balatalent_provider_sync_runs
      DROP CONSTRAINT balatalent_provider_sync_runs_provider_check;
  END IF;
END $$;

ALTER TABLE balatalent_provider_sync_runs
  ADD CONSTRAINT balatalent_provider_sync_runs_provider_check
  CHECK (provider IN (
    'adzuna',
    'jooble',
    'jsearch',
    'remotive',
    'greenhouse',
    'lever',
    'ashby',
    'recruitee',
    'smartrecruiters',
    'rss_xml',
    'json_feed',
    'schema_org',
    'company_crawl',
    'gov_feed',
    'gemini_grounding',
    'tavily',
    'exa',
    'brave_search'
  ));

ALTER TABLE balatalent_provider_sync_runs
  ADD COLUMN IF NOT EXISTS source_id text REFERENCES balatalent_opportunity_sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS duplicate_count integer NOT NULL DEFAULT 0 CHECK (duplicate_count >= 0),
  ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0 CHECK (retry_count >= 0);

-- Durable Postgres-backed discovery queue (supports FOR UPDATE SKIP LOCKED worker & optional BullMQ bridge).
CREATE TABLE IF NOT EXISTS balatalent_discovery_jobs (
  id text PRIMARY KEY,
  job_type text NOT NULL
    CHECK (job_type IN (
      'source_sync',
      'crawl_url',
      'ai_classify',
      'expire_sweep',
      'dedupe_sweep',
      'ai_search_discovery'
    )),
  source_id text REFERENCES balatalent_opportunity_sources(id) ON DELETE SET NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  next_run_at timestamptz NOT NULL DEFAULT now(),
  locked_by text CHECK (locked_by IS NULL OR char_length(locked_by) <= 120),
  locked_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  last_error text CHECK (last_error IS NULL OR char_length(last_error) <= 1000),
  requested_by_user_id text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_discovery_jobs_poll_idx
  ON balatalent_discovery_jobs(status, next_run_at ASC)
  WHERE status IN ('queued', 'failed');

CREATE INDEX IF NOT EXISTS balatalent_discovery_jobs_source_idx
  ON balatalent_discovery_jobs(source_id, created_at DESC);

-- Append-only AI processing cost & token observability ledger.
CREATE TABLE IF NOT EXISTS balatalent_ai_usage_ledger (
  id text PRIMARY KEY,
  operation text NOT NULL
    CHECK (operation IN (
      'job_classification',
      'skill_extraction',
      'web_search_discovery',
      'resume_parsing',
      'career_recommendation',
      'mentor_chat'
    )),
  provider text NOT NULL
    CHECK (provider IN ('gemini', 'tavily', 'exa', 'brave_search')),
  model_name text NOT NULL DEFAULT '' CHECK (char_length(model_name) <= 120),
  input_tokens integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 1),
  estimated_cost_usd numeric(10, 6) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  source_id text REFERENCES balatalent_opportunity_sources(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'succeeded'
    CHECK (status IN ('succeeded', 'failed', 'rate_limited')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_ai_usage_ledger_created_idx
  ON balatalent_ai_usage_ledger(created_at DESC, provider, operation);
