-- BalaTalent.ai Phase 031: Notification Preferences (additive & re-runnable).
-- Zero sequences, zero DELETE grants. Column-level UPDATE grants are enforced
-- in server/databaseGrantsMigration.sql (enabled, updated_at only).
-- Note: 'safety' category notifications are enforced non-disableable in the
-- application service layer per ADR-002 (youth-safety policy).

CREATE TABLE IF NOT EXISTS balatalent_notification_preferences (
  user_id text NOT NULL REFERENCES users(id),
  category text NOT NULL CHECK (
    category IN ('learning', 'coding', 'assessment', 'portfolio', 'mentor', 'jobs', 'safety', 'system')
  ),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_balatalent_notification_prefs_user
  ON balatalent_notification_preferences (user_id);
