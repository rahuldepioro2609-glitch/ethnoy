-- BalaTalent.ai Phase 054: Placement-Cell Drives & Interview Slot Scheduling Foundation.
-- Additive, idempotent, zero sequences, zero DELETE grants (ADR-002 & ADR-003).
-- Must run after balatalentResumeInterviewMigration.sql and before databaseGrantsMigration.sql.

CREATE TABLE IF NOT EXISTS balatalent_placement_drives (
  id text PRIMARY KEY,
  institution_id text REFERENCES users(id),
  posting_id text REFERENCES balatalent_job_postings(id),
  title text NOT NULL
    CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  organization_name text NOT NULL
    CHECK (char_length(trim(organization_name)) BETWEEN 2 AND 160),
  description text NOT NULL DEFAULT '',
  mode text NOT NULL
    CHECK (mode IN ('online', 'onsite', 'hybrid')),
  venue_or_link_label text NOT NULL DEFAULT '',
  meeting_url text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'closed', 'archived')),
  adult_only boolean NOT NULL DEFAULT true
    CHECK (adult_only = true),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_by_user_id text NOT NULL REFERENCES users(id),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_balatalent_placement_drives_status
  ON balatalent_placement_drives (status, starts_at ASC);

CREATE INDEX IF NOT EXISTS idx_balatalent_placement_drives_institution
  ON balatalent_placement_drives (institution_id, status, starts_at DESC)
  WHERE institution_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS balatalent_interview_slots (
  id text PRIMARY KEY,
  drive_id text NOT NULL REFERENCES balatalent_placement_drives(id),
  institution_id text REFERENCES users(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'booked', 'cancelled')),
  booked_by_user_id text REFERENCES users(id),
  booked_age_band_snapshot text
    CHECK (booked_age_band_snapshot IS NULL OR booked_age_band_snapshot = 'adult_18_plus'),
  booked_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_balatalent_interview_slots_drive
  ON balatalent_interview_slots (drive_id, status, starts_at ASC);

CREATE INDEX IF NOT EXISTS idx_balatalent_interview_slots_learner
  ON balatalent_interview_slots (booked_by_user_id, starts_at DESC)
  WHERE booked_by_user_id IS NOT NULL;
