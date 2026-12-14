-- Dedicated School Mobile App (Classplus-style) multi-role schema.
-- Additive and idempotent: safe to re-run via server/migrate.ts.
-- Supports Student, Parent (linked to Student), Teacher, and School Admin logins
-- scoped to each School/Institute (users.id), with Bearer-token mobile sessions.

CREATE TABLE IF NOT EXISTS school_app_accounts (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('student', 'parent', 'teacher', 'school_admin')),
  full_name text NOT NULL,
  login_id text NOT NULL,
  mobile text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  class_or_batch text NOT NULL DEFAULT '',
  roll_or_emp_code text NOT NULL DEFAULT '',
  linked_student_account_id text REFERENCES school_app_accounts(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  last_login_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_school_app_accounts_inst_login
  ON school_app_accounts (institute_id, lower(login_id))
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_school_app_accounts_inst_role
  ON school_app_accounts (institute_id, role)
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_school_app_accounts_linked_student
  ON school_app_accounts (linked_student_account_id)
  WHERE linked_student_account_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS school_app_sessions (
  id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  account_id text NOT NULL,
  account_source text NOT NULL DEFAULT 'school_app' CHECK (account_source IN ('school_app', 'center_owner')),
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('student', 'parent', 'teacher', 'school_admin')),
  device_name text NOT NULL DEFAULT '',
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_app_sessions_inst_acc
  ON school_app_sessions (institute_id, account_id)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS school_app_attendance (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_account_id text NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  batch_name text NOT NULL DEFAULT '',
  attendance_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'late')),
  remarks text NOT NULL DEFAULT '',
  marked_by_account_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, student_account_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_school_app_attendance_inst_date
  ON school_app_attendance (institute_id, attendance_date DESC);

CREATE TABLE IF NOT EXISTS school_app_homework (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  batch_name text NOT NULL DEFAULT 'All Classes',
  subject text NOT NULL DEFAULT 'General',
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  due_date text NOT NULL DEFAULT '',
  attachment_url text NOT NULL DEFAULT '',
  created_by_account_id text NOT NULL,
  created_by_name text NOT NULL DEFAULT 'Teacher',
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_school_app_homework_inst_created
  ON school_app_homework (institute_id, created_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS school_app_fees (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_account_id text NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  fee_title text NOT NULL,
  term_label text NOT NULL DEFAULT 'Tuition Fee',
  amount_inr integer NOT NULL CHECK (amount_inr >= 0),
  due_date text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue')),
  payment_mode text NOT NULL DEFAULT '',
  receipt_ref text NOT NULL DEFAULT '',
  paid_at timestamptz,
  created_by_account_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_app_fees_inst_student
  ON school_app_fees (institute_id, student_account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS school_app_notices (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'students', 'parents', 'teachers')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
  created_by_account_id text NOT NULL,
  created_by_name text NOT NULL DEFAULT 'School Admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_school_app_notices_inst_created
  ON school_app_notices (institute_id, created_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS school_app_report_cards (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_account_id text NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  exam_title text NOT NULL,
  subject text NOT NULL,
  marks_obtained numeric(7, 2) NOT NULL CHECK (marks_obtained >= 0),
  max_marks numeric(7, 2) NOT NULL CHECK (max_marks > 0),
  grade text NOT NULL DEFAULT '',
  remarks text NOT NULL DEFAULT '',
  published_at timestamptz NOT NULL DEFAULT now(),
  created_by_account_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_app_report_cards_inst_student
  ON school_app_report_cards (institute_id, student_account_id, published_at DESC);
