-- BalaTalent.ai Phase 028: Learner & Institution Notifications Foundation.
-- Additive, idempotent, zero sequences, zero DELETE grants (ADR-002 & ADR-003).
-- Must run after balatalentPortfolioMigration.sql and before databaseGrantsMigration.sql.

CREATE TABLE IF NOT EXISTS balatalent_notifications (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  institution_id text REFERENCES users(id),
  category text NOT NULL
    CHECK (category IN ('learning', 'coding', 'assessment', 'portfolio', 'mentor', 'jobs', 'safety', 'system')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  target_tab text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_balatalent_notifications_user_created
  ON balatalent_notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_balatalent_notifications_user_unread
  ON balatalent_notifications (user_id, created_at DESC)
  WHERE read_at IS NULL;
