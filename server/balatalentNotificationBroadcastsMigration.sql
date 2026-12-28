-- BalaTalent.ai Phase 036: Platform Admin Notification Broadcast Drafts (additive & re-runnable).
-- Zero sequences, zero DELETE grants. Column-level UPDATE grants are enforced
-- in server/databaseGrantsMigration.sql.
-- Note: Drafts only (no blind mass fan-out send endpoint). ADR-002 youth-safety:
-- 'jobs' category broadcasts targeting learner audiences are refused in both
-- the service layer and the CHECK constraint below.

CREATE TABLE IF NOT EXISTS balatalent_notification_broadcasts (
  id text PRIMARY KEY,
  scope text NOT NULL CHECK (scope IN ('platform', 'institution')),
  institution_id text REFERENCES users(id),
  audience_role text NOT NULL CHECK (audience_role IN ('candidate', 'center', 'all')),
  category text NOT NULL CHECK (
    category IN ('learning', 'coding', 'assessment', 'portfolio', 'mentor', 'jobs', 'safety', 'system')
  ),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  target_tab text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready_for_review', 'archived')),
  created_by_user_id text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (scope = 'platform' AND institution_id IS NULL)
    OR (scope = 'institution' AND institution_id IS NOT NULL)
  ),
  CHECK (
    category <> 'jobs' OR audience_role = 'center'
  )
);

CREATE INDEX IF NOT EXISTS idx_balatalent_notification_broadcasts_status_created
  ON balatalent_notification_broadcasts (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_balatalent_notification_broadcasts_inst_created
  ON balatalent_notification_broadcasts (institution_id, created_at DESC)
  WHERE institution_id IS NOT NULL;
