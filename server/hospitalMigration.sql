-- Hospital Management System (ET-003) schema.
-- Strictly tenant-scoped by institute_id, UUID TEXT primary keys (no sequences), soft-delete via removed_at.

CREATE TABLE IF NOT EXISTS hospital_doctors (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  specialization TEXT NOT NULL DEFAULT '',
  assignment TEXT NOT NULL DEFAULT 'OPD' CHECK (assignment IN ('OPD', 'Wards & ER')),
  duty_status TEXT NOT NULL DEFAULT 'on_duty' CHECK (duty_status IN ('on_duty', 'on_call', 'off_duty')),
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_hospital_doctors_institute
  ON hospital_doctors (institute_id, removed_at, duty_status);

CREATE TABLE IF NOT EXISTS hospital_wards (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ward_name TEXT NOT NULL,
  ward_type TEXT NOT NULL DEFAULT 'General' CHECK (ward_type IN ('ICU', 'General', 'Emergency', 'Pediatric', 'Maternity', 'Other')),
  total_beds INTEGER NOT NULL CHECK (total_beds >= 1 AND total_beds <= 5000),
  occupied_beds INTEGER NOT NULL DEFAULT 0 CHECK (occupied_beds >= 0 AND occupied_beds <= total_beds),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_hospital_wards_institute
  ON hospital_wards (institute_id, removed_at, ward_type);

CREATE TABLE IF NOT EXISTS hospital_patients (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  age INTEGER NOT NULL CHECK (age >= 0 AND age <= 150),
  gender TEXT NOT NULL CHECK (gender IN ('M', 'F', 'O')),
  phone TEXT NOT NULL DEFAULT '',
  blood_group TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_hospital_patients_institute
  ON hospital_patients (institute_id, removed_at, created_at DESC);

CREATE TABLE IF NOT EXISTS hospital_opd_visits (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES hospital_patients(id) ON DELETE CASCADE,
  doctor_id TEXT REFERENCES hospital_doctors(id) ON DELETE SET NULL,
  department TEXT NOT NULL,
  visit_category TEXT NOT NULL DEFAULT 'General' CHECK (visit_category IN ('General', 'Specialty', 'Emergency')),
  service_type TEXT NOT NULL DEFAULT 'OPD Consultation',
  status TEXT NOT NULL DEFAULT 'Waiting' CHECK (status IN ('Waiting', 'In Progress', 'Completed', 'Cancelled')),
  visit_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_hospital_opd_visits_institute_date
  ON hospital_opd_visits (institute_id, removed_at, visit_at DESC);

CREATE TABLE IF NOT EXISTS hospital_lab_orders (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES hospital_patients(id) ON DELETE CASCADE,
  doctor_id TEXT REFERENCES hospital_doctors(id) ON DELETE SET NULL,
  department TEXT NOT NULL,
  test_name TEXT NOT NULL,
  lab_category TEXT NOT NULL DEFAULT 'Blood' CHECK (lab_category IN ('Blood', 'Imaging', 'Pathology', 'Other')),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Normal', 'Urgent')),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Sample Collected', 'In Progress', 'Completed', 'Cancelled')),
  ordered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_hospital_lab_orders_institute_status
  ON hospital_lab_orders (institute_id, removed_at, status, ordered_at DESC);
