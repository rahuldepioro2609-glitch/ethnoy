-- BalaTalent.ai Phase 016: CBT / MCQ Skill Assessment Bridge Foundation.
-- Additive, idempotent, text primary keys only (zero sequences), zero DELETE grants (ADR-003).
-- Reuses Eltnoy's existing online_exam_attempts, online_exam_questions, and exams tables without
-- modifying them. Skill assessments are always unlocked regardless of age_band (ADR-002).

CREATE TABLE IF NOT EXISTS balatalent_skill_assessments (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  institution_id text REFERENCES users(id),
  skill_id text NOT NULL REFERENCES balatalent_skills(id),
  path_id text REFERENCES balatalent_learning_paths(id),
  exam_code text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  passing_percentage integer NOT NULL DEFAULT 60 CHECK (passing_percentage BETWEEN 1 AND 100),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  youth_safe boolean NOT NULL DEFAULT true,
  published_at timestamptz,
  removed_at timestamptz,
  created_by_user_id text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_balatalent_skill_assessments_status
  ON balatalent_skill_assessments (status, published_at DESC)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_balatalent_skill_assessments_inst
  ON balatalent_skill_assessments (institution_id, status)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_balatalent_skill_assessments_exam_code
  ON balatalent_skill_assessments (exam_code)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_skill_verifications (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  assessment_id text NOT NULL REFERENCES balatalent_skill_assessments(id),
  skill_id text NOT NULL REFERENCES balatalent_skills(id),
  institution_id text REFERENCES users(id),
  exam_code text NOT NULL,
  attempt_id text NOT NULL REFERENCES online_exam_attempts(id),
  score_pct integer NOT NULL CHECK (score_pct BETWEEN 0 AND 100),
  total_score numeric(8,2) NOT NULL DEFAULT 0,
  max_score numeric(8,2) NOT NULL DEFAULT 0,
  passing_percentage_snapshot integer NOT NULL CHECK (passing_percentage_snapshot BETWEEN 1 AND 100),
  passed boolean NOT NULL,
  status text NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'revoked')),
  verified_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by_user_id text REFERENCES users(id),
  revoke_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, assessment_id)
);

CREATE INDEX IF NOT EXISTS idx_balatalent_skill_verifications_user
  ON balatalent_skill_verifications (user_id, verified_at DESC);

CREATE INDEX IF NOT EXISTS idx_balatalent_skill_verifications_skill
  ON balatalent_skill_verifications (skill_id, status);
