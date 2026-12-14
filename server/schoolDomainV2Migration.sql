-- ELTNOY School Domain Foundation V2 (Additive, Idempotent Formal-School Schema).
-- Extends schoolMobileAppMigration.sql without modifying any previously applied migration.
-- Covers academic years, classes/sections, subjects, enrollments, verified parent-child links,
-- weekly timetables, structured lessons & student progress, homework submissions & reviews,
-- server-persisted online test attempts, and append-only school audit events.

CREATE TABLE IF NOT EXISTS school_academic_years (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by_account_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE UNIQUE INDEX IF NOT EXISTS school_academic_years_unique_label_idx
  ON school_academic_years (institute_id, lower(label));
CREATE INDEX IF NOT EXISTS school_academic_years_institute_idx
  ON school_academic_years (institute_id, is_current, start_date DESC);

CREATE TABLE IF NOT EXISTS school_class_sections (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academic_year_id TEXT REFERENCES school_academic_years(id) ON DELETE SET NULL,
  grade_name TEXT NOT NULL,
  section_name TEXT NOT NULL DEFAULT 'A',
  room_label TEXT NOT NULL DEFAULT '',
  class_teacher_account_id TEXT REFERENCES school_app_accounts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS school_class_sections_unique_idx
  ON school_class_sections (institute_id, lower(grade_name), lower(section_name));
CREATE INDEX IF NOT EXISTS school_class_sections_institute_idx
  ON school_class_sections (institute_id, status, grade_name);

CREATE TABLE IF NOT EXISTS school_subjects (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_section_id TEXT NOT NULL REFERENCES school_class_sections(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  icon_key TEXT NOT NULL DEFAULT 'book',
  accent_color TEXT NOT NULL DEFAULT '#0B63F6',
  teacher_account_id TEXT REFERENCES school_app_accounts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS school_subjects_unique_idx
  ON school_subjects (institute_id, class_section_id, lower(name));
CREATE INDEX IF NOT EXISTS school_subjects_teacher_idx
  ON school_subjects (institute_id, teacher_account_id);

CREATE TABLE IF NOT EXISTS school_enrollments (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academic_year_id TEXT REFERENCES school_academic_years(id) ON DELETE SET NULL,
  class_section_id TEXT NOT NULL REFERENCES school_class_sections(id) ON DELETE CASCADE,
  student_account_id TEXT NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  roll_no TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'promoted', 'withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS school_enrollments_unique_idx
  ON school_enrollments (institute_id, class_section_id, student_account_id);
CREATE INDEX IF NOT EXISTS school_enrollments_student_idx
  ON school_enrollments (institute_id, student_account_id, status);

CREATE TABLE IF NOT EXISTS school_parent_links (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_account_id TEXT NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  student_account_id TEXT NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Parent' CHECK (relationship IN ('Parent', 'Father', 'Mother', 'Guardian')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'revoked')),
  verified_by_account_id TEXT NOT NULL DEFAULT '',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS school_parent_links_unique_idx
  ON school_parent_links (institute_id, parent_account_id, student_account_id);
CREATE INDEX IF NOT EXISTS school_parent_links_parent_idx
  ON school_parent_links (institute_id, parent_account_id, status);

CREATE TABLE IF NOT EXISTS school_timetable_entries (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_section_id TEXT REFERENCES school_class_sections(id) ON DELETE CASCADE,
  class_label TEXT NOT NULL DEFAULT 'All Classes',
  subject_id TEXT REFERENCES school_subjects(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL,
  teacher_account_id TEXT REFERENCES school_app_accounts(id) ON DELETE SET NULL,
  teacher_name TEXT NOT NULL DEFAULT '',
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  room_label TEXT NOT NULL DEFAULT '',
  entry_type TEXT NOT NULL DEFAULT 'class' CHECK (entry_type IN ('class', 'break', 'assembly', 'lab')),
  change_notice TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS school_timetable_institute_day_idx
  ON school_timetable_entries (institute_id, day_of_week, start_time);

CREATE TABLE IF NOT EXISTS school_lessons (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id TEXT REFERENCES school_subjects(id) ON DELETE CASCADE,
  class_section_id TEXT REFERENCES school_class_sections(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL DEFAULT 'General',
  class_label TEXT NOT NULL DEFAULT 'All Classes',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  chapter_order INT NOT NULL DEFAULT 1 CHECK (chapter_order >= 1),
  video_url TEXT NOT NULL DEFAULT '',
  duration_label TEXT NOT NULL DEFAULT '30 min',
  notes_url TEXT NOT NULL DEFAULT '',
  teacher_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'locked', 'draft')),
  created_by_account_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS school_lessons_subject_idx
  ON school_lessons (institute_id, subject_id, chapter_order);

CREATE TABLE IF NOT EXISTS school_lesson_progress (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_account_id TEXT NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES school_lessons(id) ON DELETE CASCADE,
  progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS school_lesson_progress_unique_idx
  ON school_lesson_progress (institute_id, student_account_id, lesson_id);

CREATE TABLE IF NOT EXISTS school_homework_submissions (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  homework_id TEXT NOT NULL REFERENCES school_app_homework(id) ON DELETE CASCADE,
  student_account_id TEXT NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  submission_text TEXT NOT NULL DEFAULT '',
  attachment_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed', 'needs_revision')),
  marks_awarded NUMERIC(6,2),
  teacher_feedback TEXT NOT NULL DEFAULT '',
  reviewed_by_account_id TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS school_homework_submissions_unique_idx
  ON school_homework_submissions (institute_id, homework_id, student_account_id);
CREATE INDEX IF NOT EXISTS school_homework_submissions_student_idx
  ON school_homework_submissions (institute_id, student_account_id, status);

CREATE TABLE IF NOT EXISTS school_test_attempts (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  test_id TEXT NOT NULL,
  test_title TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT 'General',
  student_account_id TEXT NOT NULL REFERENCES school_app_accounts(id) ON DELETE CASCADE,
  answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  score NUMERIC(8,2) NOT NULL DEFAULT 0,
  max_score NUMERIC(8,2) NOT NULL DEFAULT 100,
  percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('in_progress', 'submitted')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS school_test_attempts_student_idx
  ON school_test_attempts (institute_id, student_account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS school_test_attempts_test_idx
  ON school_test_attempts (institute_id, test_id);

CREATE TABLE IF NOT EXISTS school_audit_events (
  id TEXT PRIMARY KEY,
  institute_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_account_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL DEFAULT '',
  resource_id TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS school_audit_events_institute_idx
  ON school_audit_events (institute_id, created_at DESC);
