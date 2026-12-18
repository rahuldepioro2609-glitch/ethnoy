-- ELTNOY MCQ Live Studio (Additive & Idempotent)
-- Standalone-ready module: zero server-side video hosting; YouTube Live embed + local recording + auto test series + notes marketplace.

CREATE TABLE IF NOT EXISTS mcq_studio_wallets (
  user_id text PRIMARY KEY,
  free_trials_remaining integer NOT NULL DEFAULT 3 CHECK (free_trials_remaining >= 0),
  free_trial_minutes integer NOT NULL DEFAULT 30 CHECK (free_trial_minutes > 0),
  credits_minutes integer NOT NULL DEFAULT 0 CHECK (credits_minutes >= 0),
  total_sessions_completed integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcq_studio_sessions (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  teacher_name text NOT NULL DEFAULT 'Educator',
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '',
  youtube_url text,
  youtube_video_id text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live', 'ended')),
  current_question_index integer NOT NULL DEFAULT 0,
  revealed_option_index integer,
  show_explanation boolean NOT NULL DEFAULT false,
  is_free_trial boolean NOT NULL DEFAULT false,
  max_duration_minutes integer NOT NULL DEFAULT 30,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_sessions_status
  ON mcq_studio_sessions (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_sessions_teacher
  ON mcq_studio_sessions (teacher_id, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_questions (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES mcq_studio_sessions(id) ON DELETE CASCADE,
  order_index integer NOT NULL,
  question_text text NOT NULL,
  options_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  correct_index integer NOT NULL CHECK (correct_index BETWEEN 0 AND 5),
  explanation text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_questions_session
  ON mcq_studio_questions (session_id, order_index ASC);

CREATE TABLE IF NOT EXISTS mcq_studio_test_series (
  id text PRIMARY KEY,
  session_id text NOT NULL UNIQUE REFERENCES mcq_studio_sessions(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  teacher_name text NOT NULL DEFAULT 'Educator',
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  question_count integer NOT NULL DEFAULT 0,
  price_paise integer NOT NULL DEFAULT 0 CHECK (price_paise >= 0),
  platform_commission_percent integer NOT NULL DEFAULT 15 CHECK (platform_commission_percent BETWEEN 0 AND 100),
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcq_studio_notes (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES mcq_studio_sessions(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  file_url text NOT NULL,
  price_paise integer NOT NULL DEFAULT 0 CHECK (price_paise >= 0),
  platform_commission_percent integer NOT NULL DEFAULT 15 CHECK (platform_commission_percent BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_notes_session
  ON mcq_studio_notes (session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_recharge_orders (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  pack_code text NOT NULL,
  hours integer NOT NULL CHECK (hours > 0),
  minutes integer NOT NULL CHECK (minutes > 0),
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  utr_number text,
  status text NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
