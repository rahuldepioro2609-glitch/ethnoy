-- Live Demo Availability Schedule & Admin Notification Settings (additive, re-runnable).
CREATE TABLE IF NOT EXISTS demo_trial_availability_settings (
  id TEXT PRIMARY KEY,
  admin_notify_email TEXT,
  instant_demo_enabled BOOLEAN NOT NULL DEFAULT true,
  max_bookings_per_slot INTEGER NOT NULL DEFAULT 1,
  disabled_weekdays JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO demo_trial_availability_settings (id, instant_demo_enabled, max_bookings_per_slot, disabled_weekdays)
VALUES ('default', true, 1, '[]'::jsonb)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS demo_trial_slot_blocks (
  slot_date TEXT NOT NULL,
  slot_id TEXT NOT NULL,
  is_blocked BOOLEAN NOT NULL DEFAULT true,
  note TEXT,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (slot_date, slot_id)
);

CREATE INDEX IF NOT EXISTS idx_demo_trial_slot_blocks_date
  ON demo_trial_slot_blocks (slot_date);
