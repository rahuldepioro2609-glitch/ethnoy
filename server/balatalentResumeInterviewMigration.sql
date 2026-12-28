-- BalaTalent.ai Phase 051: Structured Resume Builder & Mock Interview Prep Foundation.
-- Additive, idempotent, zero sequences, zero DELETE grants (ADR-002 & ADR-003).
-- Must run after balatalentNotificationBroadcastsMigration.sql and before databaseGrantsMigration.sql.

CREATE TABLE IF NOT EXISTS balatalent_resumes (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users(id),
  institution_id text REFERENCES users(id),
  full_name_display text NOT NULL DEFAULT '',
  target_role text NOT NULL DEFAULT '',
  location_label text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  education_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  experience_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  links_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_balatalent_resumes_institution
  ON balatalent_resumes (institution_id, updated_at DESC)
  WHERE institution_id IS NOT NULL;

-- Structured self-practice mock interview sessions (always unlocked for all learners;
-- uses deterministic rubric starter prompts, zero synthetic AI claims per ADR-004).
CREATE TABLE IF NOT EXISTS balatalent_interview_sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  institution_id text REFERENCES users(id),
  target_role text NOT NULL,
  track text NOT NULL
    CHECK (track IN ('frontend', 'backend', 'fullstack', 'data_ai', 'general_cs')),
  difficulty text NOT NULL
    CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'archived')),
  questions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  rubric_scores_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  overall_score_pct integer
    CHECK (overall_score_pct IS NULL OR (overall_score_pct >= 0 AND overall_score_pct <= 100)),
  self_reflection text NOT NULL DEFAULT '',
  completed_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_balatalent_interview_sessions_user
  ON balatalent_interview_sessions (user_id, status, updated_at DESC)
  WHERE removed_at IS NULL;
