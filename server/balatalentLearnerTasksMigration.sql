-- BalaTalent.ai Phase 5: Learner Tasks Checklist (additive & re-runnable).
-- Zero sequences, zero DELETE grants. Soft-archive via removed_at per ADR-003.
-- Column-level UPDATE grants are enforced in server/databaseGrantsMigration.sql.

CREATE TABLE IF NOT EXISTS balatalent_learner_tasks (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  target_tab text CHECK (
    target_tab IS NULL OR target_tab IN (
      'learning', 'coding', 'assessments', 'mentor', 'jobs', 'resume', 'portfolio', 'analytics', 'profile'
    )
  ),
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  due_date date,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_balatalent_learner_tasks_user_active
  ON balatalent_learner_tasks (user_id, completed, position, created_at)
  WHERE removed_at IS NULL;
