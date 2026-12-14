-- Unified ERP + LMS + Live E-Class Tables (ET-001 School, ET-004 College, ET-005 Academy, ET-006 Industry, ET-007 Government, ET-008 PSU)
-- Additive, idempotent, re-runnable migration (no transaction control; owned by server/migrate.ts).
-- Strictly soft-delete via removed_at (obeys least-privilege zero-DELETE policy in databaseGrantsMigration.sql).

CREATE TABLE IF NOT EXISTS institute_erp_lms_records (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_type_code text NOT NULL CHECK (org_type_code IN ('ET-001', 'ET-004', 'ET-005', 'ET-006', 'ET-007', 'ET-008')),
  suite text NOT NULL CHECK (suite IN ('erp', 'lms')),
  module_id text NOT NULL CHECK (module_id IN (
    'erp-students',
    'erp-batches',
    'erp-attendance',
    'erp-fees',
    'erp-faculty',
    'erp-notices',
    'erp-timetable',
    'erp-homework',
    'erp-exams',
    'erp-transport',
    'erp-departments',
    'erp-placements',
    'erp-library',
    'erp-hostel',
    'ind-products',
    'ind-orders',
    'ind-hr',
    'ind-quality',
    'gov-schemes',
    'gov-tenders',
    'gov-circulars',
    'gov-citizen',
    'psu-projects',
    'psu-tenders',
    'psu-recruitment',
    'psu-compliance',
    'lms-courses',
    'lms-materials',
    'lms-assignments',
    'school-banners',
    'school-coupons',
    'school-landing-pages',
    'school-campaigns'
  )),
  col1 text NOT NULL,
  col2 text NOT NULL DEFAULT '—',
  col3 text NOT NULL DEFAULT '—',
  col4 text NOT NULL DEFAULT '—',
  col5 text NOT NULL DEFAULT '—',
  status text NOT NULL DEFAULT 'Active',
  removed_at timestamptz,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_institute_erp_lms_records_lookup
  ON institute_erp_lms_records (institute_id, module_id, created_at DESC)
  WHERE removed_at IS NULL;

-- Live E-Class: School (ET-001) & Academy (ET-005) fee settings & ELTNOY recording credit balance
CREATE TABLE IF NOT EXISTS institute_eclass_settings (
  institute_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  org_type_code text NOT NULL CHECK (org_type_code IN ('ET-001', 'ET-004', 'ET-005')),
  institute_name text NOT NULL,
  center_code text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT 'Indore, MP',
  batch_title text NOT NULL DEFAULT 'Live E-Class Batch',
  instructor_name text NOT NULL DEFAULT 'Lead Faculty',
  monthly_fee_inr integer NOT NULL DEFAULT 999 CHECK (monthly_fee_inr > 0),
  yearly_fee_inr integer NOT NULL DEFAULT 9999 CHECK (yearly_fee_inr > 0),
  recording_credits integer NOT NULL DEFAULT 10 CHECK (recording_credits >= 0),
  is_public boolean NOT NULL DEFAULT true,
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Live E-Class sessions (live / scheduled / recorded LMS replay)
CREATE TABLE IF NOT EXISTS institute_eclass_sessions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  instructor text NOT NULL,
  schedule_label text NOT NULL DEFAULT 'Live Now',
  recorded boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'scheduled', 'recorded')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_institute_eclass_sessions_inst
  ON institute_eclass_sessions (institute_id, created_at DESC);

-- Append-only ELTNOY Recording Credit ledger (recharge & per-session recording usage)
CREATE TABLE IF NOT EXISTS institute_eclass_credit_ledger (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  txn_type text NOT NULL CHECK (txn_type IN ('recharge', 'usage')),
  credits_delta integer NOT NULL,
  amount_inr integer,
  note text NOT NULL,
  session_id text REFERENCES institute_eclass_sessions(id) ON DELETE SET NULL,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_institute_eclass_credit_ledger_inst
  ON institute_eclass_credit_ledger (institute_id, created_at DESC);

-- Append-only direct student Live E-Class enrollments (Monthly / One-Time Yearly fees)
CREATE TABLE IF NOT EXISTS institute_eclass_enrollments (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_name text NOT NULL,
  roll_no text NOT NULL,
  mobile text NOT NULL DEFAULT '',
  plan text NOT NULL CHECK (plan IN ('monthly', 'yearly')),
  amount_inr integer NOT NULL CHECK (amount_inr > 0),
  paid_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_institute_eclass_enrollments_inst
  ON institute_eclass_enrollments (institute_id, paid_at DESC);

-- Idempotent constraint upgrades for existing databases
ALTER TABLE institute_erp_lms_records
  DROP CONSTRAINT IF EXISTS institute_erp_lms_records_org_type_code_check,
  ADD CONSTRAINT institute_erp_lms_records_org_type_code_check
    CHECK (org_type_code IN ('ET-001', 'ET-004', 'ET-005', 'ET-006', 'ET-007', 'ET-008'));

ALTER TABLE institute_erp_lms_records
  DROP CONSTRAINT IF EXISTS institute_erp_lms_records_module_id_check,
  ADD CONSTRAINT institute_erp_lms_records_module_id_check
    CHECK (module_id IN (
      'erp-students',
      'erp-batches',
      'erp-attendance',
      'erp-fees',
      'erp-faculty',
      'erp-notices',
      'erp-timetable',
      'erp-homework',
      'erp-exams',
      'erp-transport',
      'erp-departments',
      'erp-placements',
      'erp-library',
      'erp-hostel',
      'ind-products',
      'ind-orders',
      'ind-hr',
      'ind-quality',
      'gov-schemes',
      'gov-tenders',
      'gov-circulars',
      'gov-citizen',
      'psu-projects',
      'psu-tenders',
      'psu-recruitment',
      'psu-compliance',
      'lms-courses',
      'lms-materials',
      'lms-assignments',
      'school-banners',
      'school-coupons',
      'school-landing-pages',
      'school-campaigns'
    ));

ALTER TABLE institute_eclass_settings
  DROP CONSTRAINT IF EXISTS institute_eclass_settings_org_type_code_check,
  ADD CONSTRAINT institute_eclass_settings_org_type_code_check
    CHECK (org_type_code IN ('ET-001', 'ET-004', 'ET-005'));
