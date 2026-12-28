-- BalaTalent.ai Phase 006: Learning Paths & Skill Graph Foundation (ADR-002, ADR-003).
-- Additive, idempotent, re-runnable migration. Must run before databaseGrantsMigration.sql.
-- Learning paths and skill progress are always accessible to every verified learner regardless of
-- age_band (youth-safety invariant: learning is strictly decoupled from age-gated recruitment).

CREATE TABLE IF NOT EXISTS balatalent_skills (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  category text NOT NULL
    CHECK (category IN (
      'programming',
      'data_ai',
      'web_mobile',
      'cloud_devops',
      'core_cs',
      'exam_prep',
      'career_readiness'
    )),
  level text NOT NULL DEFAULT 'beginner'
    CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  is_active boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_skills_category_idx
  ON balatalent_skills(category, level)
  WHERE removed_at IS NULL AND is_active = true;

CREATE TABLE IF NOT EXISTS balatalent_learning_paths (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  summary text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 1500),
  track text NOT NULL
    CHECK (track IN (
      'coding',
      'ai_ml',
      'web_dev',
      'data_science',
      'competitive_exam',
      'career_foundations'
    )),
  difficulty text NOT NULL DEFAULT 'beginner'
    CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  estimated_hours integer NOT NULL DEFAULT 10 CHECK (estimated_hours BETWEEN 1 AND 2000),
  skill_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  youth_safe boolean NOT NULL DEFAULT true,
  published_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_learning_paths_catalog_idx
  ON balatalent_learning_paths(status, track, difficulty)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_learning_paths_institution_idx
  ON balatalent_learning_paths(institution_id, status)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_path_modules (
  id text PRIMARY KEY,
  path_id text NOT NULL REFERENCES balatalent_learning_paths(id) ON DELETE RESTRICT,
  position integer NOT NULL CHECK (position >= 1),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  module_type text NOT NULL
    CHECK (module_type IN ('lesson', 'coding_lab', 'quiz', 'project', 'reading')),
  summary text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 1500),
  estimated_minutes integer NOT NULL DEFAULT 30 CHECK (estimated_minutes BETWEEN 1 AND 600),
  skill_id text REFERENCES balatalent_skills(id) ON DELETE SET NULL,
  content_ref text CHECK (content_ref IS NULL OR char_length(btrim(content_ref)) BETWEEN 1 AND 200),
  is_required boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_path_modules_order_idx
  ON balatalent_path_modules(path_id, position)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_learner_enrollments (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  path_id text NOT NULL REFERENCES balatalent_learning_paths(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'paused', 'dropped')),
  progress_pct integer NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_enrollments_user_path_idx
  ON balatalent_learner_enrollments(user_id, path_id)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS balatalent_enrollments_user_idx
  ON balatalent_learner_enrollments(user_id, last_activity_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_module_progress (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  enrollment_id text NOT NULL REFERENCES balatalent_learner_enrollments(id) ON DELETE RESTRICT,
  path_id text NOT NULL REFERENCES balatalent_learning_paths(id) ON DELETE RESTRICT,
  module_id text NOT NULL REFERENCES balatalent_path_modules(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'completed')),
  score_pct integer CHECK (score_pct IS NULL OR score_pct BETWEEN 0 AND 100),
  time_spent_seconds integer NOT NULL DEFAULT 0 CHECK (time_spent_seconds >= 0),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS balatalent_module_progress_user_module_idx
  ON balatalent_module_progress(user_id, module_id);

CREATE INDEX IF NOT EXISTS balatalent_module_progress_enrollment_idx
  ON balatalent_module_progress(enrollment_id, status);
