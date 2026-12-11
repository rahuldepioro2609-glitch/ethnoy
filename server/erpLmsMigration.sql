-- Unified School (ET-001) & Academy (ET-005) ERP + LMS Records
-- Additive, idempotent, re-runnable migration (no transaction control; owned by server/migrate.ts).
-- Strictly soft-delete via removed_at (obeys least-privilege zero-DELETE policy in databaseGrantsMigration.sql).

CREATE TABLE IF NOT EXISTS institute_erp_lms_records (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_type_code text NOT NULL CHECK (org_type_code IN ('ET-001', 'ET-005')),
  suite text NOT NULL CHECK (suite IN ('erp', 'lms')),
  module_id text NOT NULL CHECK (module_id IN (
    'erp-students',
    'erp-batches',
    'erp-attendance',
    'erp-fees',
    'erp-faculty',
    'erp-notices',
    'lms-courses',
    'lms-materials',
    'lms-assignments'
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
