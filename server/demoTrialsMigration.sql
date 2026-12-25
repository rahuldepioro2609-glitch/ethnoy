-- ELTNOY Free Demo Trial, Time-Slotted Demo Account, Follow-Up CRM & Mail Logs (4 tables).
-- Runs before databaseGrantsMigration.sql so eltnoy_app receives explicit least-privilege grants.

CREATE TABLE IF NOT EXISTS demo_trial_otps (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  verified_at TIMESTAMPTZ,
  verification_token_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_demo_trial_otps_email ON demo_trial_otps (lower(email), created_at DESC);

CREATE TABLE IF NOT EXISTS demo_trial_tickets (
  id TEXT PRIMARY KEY,
  ticket_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  mobile_login_id TEXT NOT NULL,
  demo_pin TEXT NOT NULL,
  email TEXT NOT NULL,
  org_type TEXT NOT NULL,
  org_name TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  expected_users TEXT NOT NULL,
  slot_date TEXT NOT NULL,
  slot_label TEXT NOT NULL,
  slot_start_at TIMESTAMPTZ NOT NULL,
  slot_end_at TIMESTAMPTZ NOT NULL,
  meet_room_code TEXT NOT NULL,
  demo_status TEXT NOT NULL DEFAULT 'scheduled',
  deal_status TEXT NOT NULL DEFAULT 'open',
  deal_amount_inr NUMERIC(12, 2),
  deal_plan_name TEXT,
  deal_close_reason TEXT,
  deal_closed_at TIMESTAMPTZ,
  next_followup_at TIMESTAMPTZ,
  next_followup_note TEXT,
  rating_token TEXT NOT NULL,
  rating_stars INTEGER,
  rating_feedback TEXT,
  rated_at TIMESTAMPTZ,
  brochure_sent_at TIMESTAMPTZ,
  price_list_sent_at TIMESTAMPTZ,
  completion_mail_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_demo_trial_tickets_mobile ON demo_trial_tickets (mobile_login_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_demo_trial_tickets_deal ON demo_trial_tickets (deal_status, created_at DESC);

CREATE TABLE IF NOT EXISTS demo_trial_followups (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES demo_trial_tickets(id) ON DELETE CASCADE,
  followup_at TIMESTAMPTZ NOT NULL,
  channel TEXT NOT NULL DEFAULT 'Call',
  note TEXT NOT NULL,
  outcome TEXT,
  created_by_role TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_demo_trial_followups_ticket ON demo_trial_followups (ticket_id, created_at DESC);

CREATE TABLE IF NOT EXISTS demo_trial_mail_logs (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES demo_trial_tickets(id) ON DELETE CASCADE,
  mail_type TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  delivery_status TEXT NOT NULL,
  sent_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_demo_trial_mail_logs_ticket ON demo_trial_mail_logs (ticket_id, created_at DESC);
