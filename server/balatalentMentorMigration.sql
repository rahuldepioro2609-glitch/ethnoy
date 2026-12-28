-- BalaTalent.ai Phase 012: AI Career Mentor & Study Coach Foundation (ADR-002, ADR-003, ADR-004).
-- Additive, idempotent, re-runnable migration. Must run before databaseGrantsMigration.sql.
-- Zero sequences, zero DELETE grants. balatalent_mentor_messages is append-only (SELECT, INSERT only).
-- Strict no-fake-AI contract (ADR-004): assistant messages are inserted ONLY from verified live
-- upstream model responses; when credentials or egress are unavailable, the API returns 503.

CREATE TABLE IF NOT EXISTS balatalent_mentor_sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  mode text NOT NULL DEFAULT 'study_coach'
    CHECK (mode IN ('study_coach', 'career_mentor', 'coding_hint', 'exam_prep')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  age_band_snapshot text NOT NULL DEFAULT 'unknown'
    CHECK (age_band_snapshot IN ('unknown', 'minor_under_18', 'adult_18_plus')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived')),
  message_count integer NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  last_message_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_mentor_sessions_user_idx
  ON balatalent_mentor_sessions(user_id, updated_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_mentor_messages (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES balatalent_mentor_sessions(id) ON DELETE RESTRICT,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 8000),
  provider text NOT NULL DEFAULT 'user'
    CHECK (char_length(btrim(provider)) BETWEEN 1 AND 64),
  model_name text,
  prompt_tokens integer CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
  output_tokens integer CHECK (output_tokens IS NULL OR output_tokens >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_mentor_messages_session_idx
  ON balatalent_mentor_messages(session_id, created_at ASC);

CREATE INDEX IF NOT EXISTS balatalent_mentor_messages_user_rate_idx
  ON balatalent_mentor_messages(user_id, role, created_at DESC);
