-- ELTNOY MCQ Cast Recordings — Additive Schema Upgrade (v1)
-- Safe, idempotent, re-runnable migration. Preserves all existing rows, IDs, and storage_keys.
--
-- Rollback instructions (non-destructive; preserves newly created media & metadata):
--   1. Deploy previous application revision (it ignores the new columns/tables).
--   2. Do NOT drop mcq_studio_recordings or delete media files from disk/object store.
--   3. Only if explicitly required after backup, drop ONLY the new auxiliary tables:
--      DROP TABLE IF EXISTS mcq_recording_audit_events, mcq_recording_playback_progress,
--                           mcq_recording_upload_sessions, mcq_recording_batches;
--      New columns on mcq_studio_recordings and mcq_studio_wallets may remain safely nullable/defaulted.

-- 1. Extend mcq_studio_wallets with reserved quota bytes (atomic reservation accounting).
ALTER TABLE mcq_studio_wallets
  ADD COLUMN IF NOT EXISTS storage_reserved_bytes bigint NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'mcq_studio_wallets_reserved_nonneg'
       AND conrelid = 'mcq_studio_wallets'::regclass
  ) THEN
    ALTER TABLE mcq_studio_wallets
      ADD CONSTRAINT mcq_studio_wallets_reserved_nonneg CHECK (storage_reserved_bytes >= 0);
  END IF;
END $$;

-- 2. Extend mcq_studio_recordings additively (preserve existing columns, IDs, and storage_key values).
ALTER TABLE mcq_studio_recordings
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS course_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS chapter_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'upload',
  ADD COLUMN IF NOT EXISTS source_event_id text,
  ADD COLUMN IF NOT EXISTS external_provider text,
  ADD COLUMN IF NOT EXISTS external_video_id text,
  ADD COLUMN IF NOT EXISTS thumbnail_url text,
  ADD COLUMN IF NOT EXISTS media_state text NOT NULL DEFAULT 'ready',
  ADD COLUMN IF NOT EXISTS publication_state text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS publish_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS duration_ms bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS purge_after timestamptz,
  ADD COLUMN IF NOT EXISTS checksum_sha256 text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'mcq_studio_recordings_source_type_chk'
       AND conrelid = 'mcq_studio_recordings'::regclass
  ) THEN
    ALTER TABLE mcq_studio_recordings
      ADD CONSTRAINT mcq_studio_recordings_source_type_chk
      CHECK (source_type IN ('upload', 'browser_record', 'live_session', 'youtube_link'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'mcq_studio_recordings_media_state_chk'
       AND conrelid = 'mcq_studio_recordings'::regclass
  ) THEN
    ALTER TABLE mcq_studio_recordings
      ADD CONSTRAINT mcq_studio_recordings_media_state_chk
      CHECK (media_state IN ('uploading', 'processing', 'ready', 'failed'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'mcq_studio_recordings_publication_state_chk'
       AND conrelid = 'mcq_studio_recordings'::regclass
  ) THEN
    ALTER TABLE mcq_studio_recordings
      ADD CONSTRAINT mcq_studio_recordings_publication_state_chk
      CHECK (publication_state IN ('draft', 'scheduled', 'published'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'mcq_studio_recordings_visibility_chk'
       AND conrelid = 'mcq_studio_recordings'::regclass
  ) THEN
    ALTER TABLE mcq_studio_recordings
      ADD CONSTRAINT mcq_studio_recordings_visibility_chk
      CHECK (visibility IN ('private', 'batches', 'public'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'mcq_studio_recordings_duration_ms_nonneg'
       AND conrelid = 'mcq_studio_recordings'::regclass
  ) THEN
    ALTER TABLE mcq_studio_recordings
      ADD CONSTRAINT mcq_studio_recordings_duration_ms_nonneg CHECK (duration_ms >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'mcq_studio_recordings_version_pos'
       AND conrelid = 'mcq_studio_recordings'::regclass
  ) THEN
    ALTER TABLE mcq_studio_recordings
      ADD CONSTRAINT mcq_studio_recordings_version_pos CHECK (version >= 1);
  END IF;
END $$;

-- Conservative backfill for legacy rows (only updates rows still at default values).
UPDATE mcq_studio_recordings
   SET publication_state = CASE WHEN is_public = true THEN 'published' ELSE 'draft' END,
       visibility        = CASE WHEN is_public = true THEN 'public'    ELSE 'private' END,
       published_at      = CASE WHEN is_public = true AND published_at IS NULL THEN created_at ELSE published_at END,
       duration_ms       = CASE WHEN duration_ms = 0 AND duration_seconds > 0 THEN duration_seconds::bigint * 1000 ELSE duration_ms END,
       deleted_at        = CASE WHEN status = 'archived' AND deleted_at IS NULL THEN COALESCE(updated_at, created_at) ELSE deleted_at END
 WHERE (publication_state = 'draft' AND visibility = 'private' AND is_public = true)
    OR (duration_ms = 0 AND duration_seconds > 0)
    OR (status = 'archived' AND deleted_at IS NULL);

-- Unique source_event_id prevents duplicate Live Studio end-of-class recordings.
CREATE UNIQUE INDEX IF NOT EXISTS idx_mcq_studio_recordings_source_event
  ON mcq_studio_recordings (source_event_id)
  WHERE source_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mcq_studio_recordings_teacher_created
  ON mcq_studio_recordings (teacher_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_mcq_studio_recordings_due_publish
  ON mcq_studio_recordings (publish_at)
  WHERE publication_state = 'scheduled' AND deleted_at IS NULL;

-- 3. Batch assignment join table (many-to-many recording <-> LMS batch).
CREATE TABLE IF NOT EXISTS mcq_recording_batches (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  recording_id text NOT NULL REFERENCES mcq_studio_recordings(id) ON DELETE CASCADE,
  batch_id text NOT NULL REFERENCES mcq_studio_lms_batches(id) ON DELETE CASCADE,
  assigned_by text NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT NOW(),
  UNIQUE (recording_id, batch_id)
);

CREATE INDEX IF NOT EXISTS idx_mcq_recording_batches_batch
  ON mcq_recording_batches (batch_id, recording_id);

CREATE INDEX IF NOT EXISTS idx_mcq_recording_batches_teacher
  ON mcq_recording_batches (teacher_id, batch_id);

-- 4. Atomic upload sessions (quota reservations, expiry, idempotency).
CREATE TABLE IF NOT EXISTS mcq_recording_upload_sessions (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  recording_id text REFERENCES mcq_studio_recordings(id) ON DELETE SET NULL,
  expected_bytes bigint NOT NULL CHECK (expected_bytes >= 0),
  reserved_bytes bigint NOT NULL CHECK (reserved_bytes >= 0),
  actual_bytes bigint NOT NULL DEFAULT 0 CHECK (actual_bytes >= 0),
  mime_type text NOT NULL DEFAULT 'video/webm',
  file_name text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT 'Recorded MCQ Class',
  subject text NOT NULL DEFAULT 'General',
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'completed', 'aborted', 'expired')),
  idempotency_key text,
  expires_at timestamptz NOT NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mcq_recording_uploads_idem
  ON mcq_recording_upload_sessions (teacher_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mcq_recording_uploads_open_exp
  ON mcq_recording_upload_sessions (expires_at)
  WHERE state = 'open';

-- 5. Viewer playback progress & watch analytics (distinguishes resume vs non-skipped watched time).
CREATE TABLE IF NOT EXISTS mcq_recording_playback_progress (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  user_id text NOT NULL,
  user_role text NOT NULL DEFAULT 'student',
  recording_id text NOT NULL REFERENCES mcq_studio_recordings(id) ON DELETE CASCADE,
  resume_seconds integer NOT NULL DEFAULT 0 CHECK (resume_seconds >= 0),
  watched_seconds integer NOT NULL DEFAULT 0 CHECK (watched_seconds >= 0),
  max_position_seconds integer NOT NULL DEFAULT 0 CHECK (max_position_seconds >= 0),
  completed boolean NOT NULL DEFAULT false,
  last_reported_at timestamptz NOT NULL DEFAULT NOW(),
  last_seen_at timestamptz NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, recording_id)
);

CREATE INDEX IF NOT EXISTS idx_mcq_recording_progress_rec
  ON mcq_recording_playback_progress (recording_id, last_seen_at DESC);

-- 6. Audit events for recording actions.
CREATE TABLE IF NOT EXISTS mcq_recording_audit_events (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  actor_id text NOT NULL,
  action text NOT NULL,
  target_id text NOT NULL,
  details_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mcq_recording_audit_teacher
  ON mcq_recording_audit_events (teacher_id, created_at DESC);
