-- Persistent Live Meet Scheduled Meetings (additive, re-runnable).
CREATE TABLE IF NOT EXISTS live_meet_schedules (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  meeting_date TEXT NOT NULL,
  meeting_time TEXT NOT NULL,
  room_code TEXT NOT NULL UNIQUE,
  host_name TEXT NOT NULL DEFAULT 'ELTNOY Host',
  status TEXT NOT NULL DEFAULT 'Scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_live_meet_schedules_created
  ON live_meet_schedules (created_at DESC);
