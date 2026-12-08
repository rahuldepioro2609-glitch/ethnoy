-- Institute Workspace (Sections 01-17) additive, re-runnable PostgreSQL migration.
-- All tables are tenant-scoped by institute_id -> users(id) and use text UUID primary keys
-- (no sequences). Every table is registered in databaseGrantsMigration.sql.

CREATE TABLE IF NOT EXISTS institute_branches (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 150),
  code text NOT NULL CHECK (char_length(btrim(code)) BETWEEN 2 AND 40),
  city text NOT NULL CHECK (char_length(btrim(city)) BETWEEN 2 AND 100),
  state text NOT NULL DEFAULT '' CHECK (char_length(state) <= 100),
  coordinator_name text NOT NULL CHECK (char_length(btrim(coordinator_name)) BETWEEN 2 AND 120),
  coordinator_email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, code)
);
CREATE INDEX IF NOT EXISTS institute_branches_institute_idx
  ON institute_branches(institute_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_exams (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_code text NOT NULL CHECK (char_length(btrim(exam_code)) BETWEEN 2 AND 40),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  category text NOT NULL CHECK (category IN ('Scholarship', 'Recruitment', 'Admission', 'Mock', 'Certification', 'Other')),
  mode text NOT NULL CHECK (mode IN ('Online CBT', 'Offline', 'Hybrid')),
  eligibility text NOT NULL CHECK (char_length(btrim(eligibility)) BETWEEN 2 AND 300),
  academic_year text NOT NULL DEFAULT '2026-27',
  app_open_date date NOT NULL,
  app_close_date date NOT NULL,
  exam_date date NOT NULL,
  exam_time text NOT NULL DEFAULT '10:00',
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 10 AND 600),
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  sessions_info text NOT NULL DEFAULT '',
  fee_paise bigint NOT NULL DEFAULT 0 CHECK (fee_paise >= 0),
  refund_policy text NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  approval_mode text NOT NULL DEFAULT 'single' CHECK (approval_mode IN ('single', 'dual')),
  lifecycle_status text NOT NULL DEFAULT 'draft'
    CHECK (lifecycle_status IN ('draft', 'pending_approval', 'needs_changes', 'approved', 'published', 'registration_open', 'closed', 'cancelled', 'archived')),
  status_reason text NOT NULL DEFAULT '',
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  approved_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, exam_code),
  CHECK (app_close_date >= app_open_date)
);
CREATE INDEX IF NOT EXISTS institute_exams_institute_idx
  ON institute_exams(institute_id, exam_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_exam_broadcasts (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text NOT NULL REFERENCES institute_exams(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('all_registered', 'verified_only', 'pending_verification', 'admit_card_released')),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 3 AND 180),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 5 AND 4000),
  recipient_count integer NOT NULL DEFAULT 0 CHECK (recipient_count >= 0),
  channel text NOT NULL DEFAULT 'portal_notice' CHECK (channel IN ('portal_notice', 'email', 'sms')),
  status text NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'provider_unavailable')),
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_exam_broadcasts_idx
  ON institute_exam_broadcasts(institute_id, exam_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_app_forms (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  fields_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  document_rules_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  open_at timestamptz,
  close_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_app_forms_idx
  ON institute_app_forms(institute_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_candidate_applications (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  form_id text REFERENCES institute_app_forms(id) ON DELETE SET NULL,
  application_number text NOT NULL CHECK (char_length(btrim(application_number)) BETWEEN 3 AND 60),
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  candidate_email text NOT NULL DEFAULT '',
  candidate_mobile text NOT NULL DEFAULT '',
  form_data_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  documents_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  stage text NOT NULL DEFAULT 'submitted' CHECK (stage IN ('started', 'profile', 'documents', 'submitted')),
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'waived')),
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'verified', 'correction_requested', 'flagged', 'rejected')),
  review_reason text NOT NULL DEFAULT '',
  reviewer_id text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, application_number)
);
CREATE INDEX IF NOT EXISTS institute_candidate_applications_idx
  ON institute_candidate_applications(institute_id, review_status, created_at DESC);
-- Applicants & Verification (2026-11-29): one examination's applications, newest first, paged.
CREATE INDEX IF NOT EXISTS institute_candidate_applications_exam_idx
  ON institute_candidate_applications(institute_id, exam_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_verification_logs (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id text NOT NULL REFERENCES institute_candidate_applications(id) ON DELETE CASCADE,
  reviewer_id text REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('verified', 'correction_requested', 'flagged', 'rejected')),
  target_field text NOT NULL DEFAULT '',
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_verification_logs_idx
  ON institute_verification_logs(institute_id, application_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_fee_transactions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  application_id text REFERENCES institute_candidate_applications(id) ON DELETE SET NULL,
  txn_ref text NOT NULL CHECK (char_length(btrim(txn_ref)) BETWEEN 3 AND 80),
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  payment_method text NOT NULL DEFAULT 'UPI' CHECK (payment_method IN ('UPI', 'Card', 'NetBanking', 'Challan', 'Manual')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('initiated', 'pending', 'successful', 'failed', 'refunded')),
  gateway_ref text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, txn_ref)
);
CREATE INDEX IF NOT EXISTS institute_fee_transactions_idx
  ON institute_fee_transactions(institute_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_fee_refunds (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id text NOT NULL REFERENCES institute_fee_transactions(id) ON DELETE CASCADE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 5 AND 500),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected', 'processed')),
  requested_by text REFERENCES users(id) ON DELETE SET NULL,
  approved_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_fee_refunds_idx
  ON institute_fee_refunds(institute_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_admit_card_templates (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  template_name text NOT NULL CHECK (char_length(btrim(template_name)) BETWEEN 2 AND 120),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  header_title text NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  show_photo boolean NOT NULL DEFAULT true,
  show_qr boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_admit_card_templates_idx
  ON institute_admit_card_templates(institute_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS institute_hall_tickets (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text NOT NULL REFERENCES institute_exams(id) ON DELETE CASCADE,
  application_id text REFERENCES institute_candidate_applications(id) ON DELETE SET NULL,
  roll_number text NOT NULL CHECK (char_length(btrim(roll_number)) BETWEEN 3 AND 60),
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  center_code text NOT NULL DEFAULT '',
  center_name text NOT NULL DEFAULT '',
  seat_number text NOT NULL DEFAULT '',
  exam_date date NOT NULL,
  exam_time text NOT NULL DEFAULT '10:00',
  qr_token_hash text NOT NULL,
  release_status text NOT NULL DEFAULT 'generated' CHECK (release_status IN ('generated', 'released', 'revoked')),
  download_count integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  generated_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  UNIQUE (institute_id, exam_id, roll_number)
);
CREATE INDEX IF NOT EXISTS institute_hall_tickets_idx
  ON institute_hall_tickets(institute_id, exam_id, release_status);
-- One admit card per application and exam, enforced by the database (concurrent generation cannot
-- create a second card for the same candidate).
CREATE UNIQUE INDEX IF NOT EXISTS institute_hall_tickets_application_idx
  ON institute_hall_tickets(exam_id, application_id) WHERE application_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS institute_questions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 2 AND 80),
  topic text NOT NULL DEFAULT '' CHECK (char_length(topic) <= 120),
  difficulty text NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  question_type text NOT NULL DEFAULT 'mcq' CHECK (question_type IN ('mcq', 'multi_select', 'true_false', 'descriptive')),
  question_text text NOT NULL CHECK (char_length(btrim(question_text)) BETWEEN 3 AND 4000),
  options_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  correct_answer text NOT NULL DEFAULT '',
  explanation text NOT NULL DEFAULT '',
  marks numeric(6,2) NOT NULL DEFAULT 1 CHECK (marks > 0),
  negative_marks numeric(6,2) NOT NULL DEFAULT 0 CHECK (negative_marks >= 0),
  tags text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  moderation_status text NOT NULL DEFAULT 'draft'
    CHECK (moderation_status IN ('draft', 'in_review', 'approved', 'rejected', 'archived')),
  authored_by text REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_questions_idx
  ON institute_questions(institute_id, moderation_status, subject);

CREATE TABLE IF NOT EXISTS institute_paper_blueprints (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  total_marks numeric(8,2) NOT NULL DEFAULT 0 CHECK (total_marks >= 0),
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 10 AND 600),
  sections_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  question_ids_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_locked boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  locked_by text REFERENCES users(id) ON DELETE SET NULL,
  locked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_paper_blueprints_idx
  ON institute_paper_blueprints(institute_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_cbt_sessions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  application_id text REFERENCES institute_candidate_applications(id) ON DELETE SET NULL,
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  roll_number text NOT NULL CHECK (char_length(btrim(roll_number)) BETWEEN 2 AND 60),
  room_name text NOT NULL DEFAULT 'Room A',
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'active', 'reconnecting', 'disconnected', 'submitted')),
  started_at timestamptz,
  authoritative_end_at timestamptz,
  last_heartbeat_at timestamptz,
  autosave_count integer NOT NULL DEFAULT 0 CHECK (autosave_count >= 0),
  invigilator_name text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_cbt_sessions_idx
  ON institute_cbt_sessions(institute_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS institute_cbt_incidents (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id text NOT NULL REFERENCES institute_cbt_sessions(id) ON DELETE CASCADE,
  flag_type text NOT NULL CHECK (flag_type IN ('focus_loss', 'device_switch', 'network_retry', 'other')),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  note text NOT NULL DEFAULT '',
  review_status text NOT NULL DEFAULT 'open' CHECK (review_status IN ('open', 'reviewed', 'escalated', 'dismissed')),
  reviewed_by text REFERENCES users(id) ON DELETE SET NULL,
  review_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_cbt_incidents_idx
  ON institute_cbt_incidents(institute_id, review_status, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_exam_results (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text NOT NULL REFERENCES institute_exams(id) ON DELETE CASCADE,
  application_id text REFERENCES institute_candidate_applications(id) ON DELETE SET NULL,
  roll_number text NOT NULL CHECK (char_length(btrim(roll_number)) BETWEEN 2 AND 60),
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  raw_score numeric(8,2) NOT NULL DEFAULT 0,
  max_score numeric(8,2) NOT NULL DEFAULT 100 CHECK (max_score > 0),
  percentage numeric(6,2) NOT NULL DEFAULT 0,
  rank_position integer CHECK (rank_position IS NULL OR rank_position > 0),
  qualifying_status text NOT NULL DEFAULT 'pending' CHECK (qualifying_status IN ('passed', 'failed', 'pending')),
  evaluation_status text NOT NULL DEFAULT 'pending'
    CHECK (evaluation_status IN ('pending', 'evaluated', 'moderated', 'approved', 'published')),
  answer_key_approved_by text REFERENCES users(id) ON DELETE SET NULL,
  final_approved_by text REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, exam_id, roll_number)
);
CREATE INDEX IF NOT EXISTS institute_exam_results_idx
  ON institute_exam_results(institute_id, exam_id, evaluation_status);

CREATE TABLE IF NOT EXISTS institute_result_appeals (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  result_id text NOT NULL REFERENCES institute_exam_results(id) ON DELETE CASCADE,
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 5 AND 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved', 'rejected')),
  resolution_note text NOT NULL DEFAULT '',
  resolved_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_result_appeals_idx
  ON institute_result_appeals(institute_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_saved_reports (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 3 AND 160),
  dataset text NOT NULL CHECK (dataset IN ('applications', 'exams', 'fees', 'attendance', 'results')),
  filters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  columns_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  output_format text NOT NULL DEFAULT 'csv' CHECK (output_format IN ('csv', 'json')),
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  last_generated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_saved_reports_idx
  ON institute_saved_reports(institute_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_attendance_logs (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  roll_number text NOT NULL CHECK (char_length(btrim(roll_number)) BETWEEN 2 AND 60),
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  center_name text NOT NULL DEFAULT '',
  session_name text NOT NULL DEFAULT 'Morning',
  status text NOT NULL CHECK (status IN ('present', 'absent', 'late', 'exception')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('qr_scan', 'manual', 'import')),
  reason text NOT NULL DEFAULT '',
  actor_id text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_attendance_logs_idx
  ON institute_attendance_logs(institute_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_interviews (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  application_number text NOT NULL DEFAULT '',
  panel_name text NOT NULL CHECK (char_length(btrim(panel_name)) BETWEEN 2 AND 80),
  panelist_names text NOT NULL DEFAULT '',
  scheduled_date date NOT NULL,
  start_time text NOT NULL CHECK (start_time ~ '^\d{2}:\d{2}$'),
  end_time text NOT NULL CHECK (end_time ~ '^\d{2}:\d{2}$'),
  mode text NOT NULL DEFAULT 'video' CHECK (mode IN ('video', 'in_person')),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed', 'cancelled')),
  consent_recorded boolean NOT NULL DEFAULT false,
  recording_enabled boolean NOT NULL DEFAULT false,
  meeting_ref text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT recording_enabled OR consent_recorded)
);
CREATE INDEX IF NOT EXISTS institute_interviews_idx
  ON institute_interviews(institute_id, scheduled_date, start_time);

CREATE TABLE IF NOT EXISTS institute_interview_scorecards (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interview_id text NOT NULL REFERENCES institute_interviews(id) ON DELETE CASCADE,
  panelist_name text NOT NULL CHECK (char_length(btrim(panelist_name)) BETWEEN 2 AND 120),
  subject_score numeric(4,2) NOT NULL CHECK (subject_score BETWEEN 0 AND 10),
  communication_score numeric(4,2) NOT NULL CHECK (communication_score BETWEEN 0 AND 10),
  pedagogy_score numeric(4,2) NOT NULL CHECK (pedagogy_score BETWEEN 0 AND 10),
  problem_solving_score numeric(4,2) NOT NULL CHECK (problem_solving_score BETWEEN 0 AND 10),
  remarks text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'approved')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_interview_scorecards_idx
  ON institute_interview_scorecards(institute_id, interview_id, created_at DESC);

-- Interview cancellation and rescheduling history (2026-11-28). Append-only: the API role may only read and
-- add rows, so earlier dates, times, panels and reasons are never overwritten. Written in the same
-- transaction as the change to institute_interviews.
CREATE TABLE IF NOT EXISTS institute_interview_changes (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interview_id text NOT NULL REFERENCES institute_interviews(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('cancelled', 'rescheduled')),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 5 AND 500),
  previous_json jsonb NOT NULL,
  new_json jsonb,
  actor_id text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((action = 'cancelled' AND new_json IS NULL) OR (action = 'rescheduled' AND new_json IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS institute_interview_changes_idx
  ON institute_interview_changes(institute_id, interview_id, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_training_courses (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  category text NOT NULL DEFAULT 'General',
  module_count integer NOT NULL DEFAULT 1 CHECK (module_count BETWEEN 1 AND 100),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_training_courses_idx
  ON institute_training_courses(institute_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS institute_training_sessions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id text REFERENCES institute_training_courses(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  session_date date NOT NULL,
  session_time text NOT NULL DEFAULT '10:00',
  visibility text NOT NULL DEFAULT 'draft' CHECK (visibility IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_training_sessions_idx
  ON institute_training_sessions(institute_id, session_date);

CREATE TABLE IF NOT EXISTS institute_training_enrollments (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id text NOT NULL REFERENCES institute_training_courses(id) ON DELETE CASCADE,
  learner_name text NOT NULL CHECK (char_length(btrim(learner_name)) BETWEEN 2 AND 120),
  learner_email text NOT NULL DEFAULT '',
  completed_modules integer NOT NULL DEFAULT 0 CHECK (completed_modules >= 0),
  assessment_score numeric(5,2) CHECK (assessment_score IS NULL OR (assessment_score BETWEEN 0 AND 100)),
  certificate_code text UNIQUE,
  issued_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_training_enrollments_idx
  ON institute_training_enrollments(institute_id, course_id);
-- One enrolment per learner per course (2026-11-28). A learner is identified by email when one is given;
-- without an email, by name, so an accidental repeat is refused and two people with the same name need an
-- email to tell them apart. The database decides, so concurrent requests cannot both succeed.
CREATE UNIQUE INDEX IF NOT EXISTS institute_training_enrollments_email_uidx
  ON institute_training_enrollments(institute_id, course_id, lower(learner_email))
  WHERE learner_email <> '';
CREATE UNIQUE INDEX IF NOT EXISTS institute_training_enrollments_name_uidx
  ON institute_training_enrollments(institute_id, course_id, lower(btrim(learner_name)))
  WHERE learner_email = '';

CREATE TABLE IF NOT EXISTS institute_support_tickets (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_code text NOT NULL CHECK (char_length(btrim(ticket_code)) BETWEEN 3 AND 40),
  category text NOT NULL CHECK (category IN ('Payment', 'Access', 'Examination', 'Technical', 'Compliance', 'Other')),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 4 AND 180),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 10 AND 4000),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'resolved')),
  owner_team text NOT NULL DEFAULT 'Platform Support',
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, ticket_code)
);
CREATE INDEX IF NOT EXISTS institute_support_tickets_idx
  ON institute_support_tickets(institute_id, status, created_at DESC);

-- Create Examination wizard (2026-11-28): the examination's configuration as the Institute prepared it:
-- which applicant fields the future applicant form asks for (required, optional or hidden), qualifications,
-- eligibility, required documents, category-wise fees (configuration only; nothing is paid), dates and form
-- settings. It holds settings, never applicant data. Validated by the API (src/utils/examConfig.ts, strict
-- schema); the database adds a type and size limit. Additive: existing examinations get '{}' (no configuration).
ALTER TABLE institute_exams ADD COLUMN IF NOT EXISTS exam_config_json jsonb NOT NULL DEFAULT '{}'::jsonb;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institute_exams_config_shape_check' AND conrelid = 'institute_exams'::regclass) THEN
    ALTER TABLE institute_exams ADD CONSTRAINT institute_exams_config_shape_check
      CHECK (jsonb_typeof(exam_config_json) = 'object' AND octet_length(exam_config_json::text) <= 65536);
  END IF;
END
$$;

-- Tender to Question Paper (2026-11-29). Additive. A tender is an Institute's specification for the questions
-- it needs for one examination (subject, type, difficulty mix, count, marks, deadline). Questions are entered
-- by the Institute account against the tender (paper-setter accounts wait for Q117 / D-08 / C-18) and reviewed
-- with the existing moderation. Papers are immutable versions generated from approved tender questions and can
-- be finalized inside the Institute; nothing is sent to ELTNOY until decision F-5.
CREATE TABLE IF NOT EXISTS institute_tenders (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text NOT NULL REFERENCES institute_exams(id) ON DELETE CASCADE,
  tender_code text NOT NULL CHECK (char_length(btrim(tender_code)) BETWEEN 3 AND 40),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 2 AND 80),
  question_type text NOT NULL CHECK (question_type IN ('mcq', 'multi_select', 'true_false', 'descriptive')),
  required_count integer NOT NULL CHECK (required_count BETWEEN 1 AND 1000),
  easy_count integer NOT NULL DEFAULT 0 CHECK (easy_count >= 0),
  medium_count integer NOT NULL DEFAULT 0 CHECK (medium_count >= 0),
  hard_count integer NOT NULL DEFAULT 0 CHECK (hard_count >= 0),
  marks_per_question numeric(6,2) NOT NULL CHECK (marks_per_question > 0 AND marks_per_question <= 100),
  negative_marks numeric(6,2) NOT NULL DEFAULT 0 CHECK (negative_marks >= 0 AND negative_marks <= marks_per_question),
  deadline timestamptz NOT NULL,
  topics text NOT NULL DEFAULT '' CHECK (char_length(topics) <= 2000),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 4000),
  languages text[] NOT NULL DEFAULT ARRAY['English']::text[] CHECK (cardinality(languages) BETWEEN 1 AND 10),
  setter_requirements text NOT NULL DEFAULT '' CHECK (char_length(setter_requirements) <= 1000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed', 'cancelled')),
  status_reason text NOT NULL DEFAULT '' CHECK (char_length(status_reason) <= 500),
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, tender_code),
  CHECK (easy_count + medium_count + hard_count = required_count)
);
CREATE INDEX IF NOT EXISTS institute_tenders_idx ON institute_tenders(institute_id, exam_id, created_at DESC);

-- Append-only history of each tender's status changes and edits (the API role may only insert).
CREATE TABLE IF NOT EXISTS institute_tender_events (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tender_id text NOT NULL REFERENCES institute_tenders(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('created', 'edited', 'opened', 'closed', 'cancelled', 'paper_generated', 'paper_finalized', 'questions_reviewed')),
  from_status text NOT NULL DEFAULT '',
  to_status text NOT NULL DEFAULT '',
  detail text NOT NULL DEFAULT '' CHECK (char_length(detail) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_tender_events_idx ON institute_tender_events(institute_id, tender_id, created_at DESC);

-- Questions entered against a tender, the language they are written in, and the reason for a rejection.
ALTER TABLE institute_questions ADD COLUMN IF NOT EXISTS tender_id text REFERENCES institute_tenders(id) ON DELETE SET NULL;
ALTER TABLE institute_questions ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT '';
ALTER TABLE institute_questions ADD COLUMN IF NOT EXISTS moderation_reason text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS institute_questions_tender_idx ON institute_questions(institute_id, tender_id, moderation_status) WHERE tender_id IS NOT NULL;
-- The same question text cannot be entered twice for one tender (also under concurrent requests).
CREATE UNIQUE INDEX IF NOT EXISTS institute_questions_tender_text_uidx
  ON institute_questions(tender_id, md5(lower(regexp_replace(btrim(question_text), '\s+', ' ', 'g'))))
  WHERE tender_id IS NOT NULL;

-- Immutable paper versions: a snapshot of every selected question (answer keys stored apart), the rules and
-- seed used, and the totals. Only the status may change, once, from draft to final; one final per tender.
CREATE TABLE IF NOT EXISTS institute_paper_versions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tender_id text NOT NULL REFERENCES institute_tenders(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  rules_json jsonb NOT NULL CHECK (jsonb_typeof(rules_json) = 'object'),
  questions_json jsonb NOT NULL CHECK (jsonb_typeof(questions_json) = 'array'),
  answer_key_json jsonb NOT NULL CHECK (jsonb_typeof(answer_key_json) = 'array'),
  question_count integer NOT NULL CHECK (question_count > 0),
  total_marks numeric(8,2) NOT NULL CHECK (total_marks > 0),
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 10 AND 600),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final')),
  finalized_at timestamptz,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, tender_id, version),
  CHECK ((status = 'final') = (finalized_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS institute_paper_versions_final_uidx ON institute_paper_versions(tender_id) WHERE status = 'final';
CREATE OR REPLACE FUNCTION institute_paper_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'institute_paper_versions rows are permanent';
  END IF;
  IF OLD.status <> 'draft' OR NEW.status <> 'final'
     OR NEW.questions_json IS DISTINCT FROM OLD.questions_json OR NEW.answer_key_json IS DISTINCT FROM OLD.answer_key_json
     OR NEW.rules_json IS DISTINCT FROM OLD.rules_json OR NEW.total_marks IS DISTINCT FROM OLD.total_marks
     OR NEW.question_count IS DISTINCT FROM OLD.question_count OR NEW.version IS DISTINCT FROM OLD.version
     OR NEW.tender_id IS DISTINCT FROM OLD.tender_id OR NEW.institute_id IS DISTINCT FROM OLD.institute_id THEN
    RAISE EXCEPTION 'a paper version can only be finalized once and is otherwise unchangeable';
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS institute_paper_versions_guard ON institute_paper_versions;
CREATE TRIGGER institute_paper_versions_guard BEFORE UPDATE OR DELETE ON institute_paper_versions
  FOR EACH ROW EXECUTE FUNCTION institute_paper_versions_guard();

-- Question review history (2026-11-29, Product Owner decision: ELTNOY Super Admins approve, reject or return
-- Institute questions; Institutes submit, withdraw, correct and resubmit, or archive). Append-only: the API
-- role may only insert. actor_role tells which side acted.
CREATE TABLE IF NOT EXISTS institute_question_events (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id text NOT NULL REFERENCES institute_questions(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('created', 'edited', 'submitted', 'withdrawn', 'approved', 'rejected', 'returned', 'archived')),
  actor_role text NOT NULL CHECK (actor_role IN ('institute', 'eltnoy')),
  from_status text NOT NULL DEFAULT '',
  to_status text NOT NULL DEFAULT '',
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_question_events_idx ON institute_question_events(institute_id, question_id, created_at DESC);
CREATE INDEX IF NOT EXISTS institute_question_events_recent_idx ON institute_question_events(institute_id, created_at DESC);
-- The ELTNOY review queue reads questions awaiting review across Institutes, oldest first.
CREATE INDEX IF NOT EXISTS institute_questions_review_idx ON institute_questions(moderation_status, updated_at);
CREATE INDEX IF NOT EXISTS institute_questions_bank_idx ON institute_questions(institute_id, moderation_status, created_at DESC);

-- Question Bank stage 2 (2026-11-29): bulk add and Excel / CSV import. One row per saved import attempt
-- (imported, or refused because some rows had problems). Imports are all or nothing. Append-only: the API role
-- may only insert. errors_json keeps row, column and problem only (never question content).
CREATE TABLE IF NOT EXISTS institute_question_imports (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('csv', 'xlsx', 'bulk_add')),
  file_name text NOT NULL DEFAULT '' CHECK (char_length(file_name) <= 120),
  status text NOT NULL CHECK (status IN ('imported', 'failed')),
  total_rows integer NOT NULL CHECK (total_rows BETWEEN 1 AND 500),
  imported_rows integer NOT NULL DEFAULT 0,
  error_count integer NOT NULL DEFAULT 0,
  errors_json jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(errors_json) = 'array' AND jsonb_array_length(errors_json) <= 200),
  submitted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'imported' AND imported_rows = total_rows AND error_count = 0)
    OR (status = 'failed' AND imported_rows = 0 AND error_count > 0 AND submitted = false)
  )
);
CREATE INDEX IF NOT EXISTS institute_question_imports_idx ON institute_question_imports(institute_id, created_at DESC);
ALTER TABLE institute_questions ADD COLUMN IF NOT EXISTS import_id text REFERENCES institute_question_imports(id);
CREATE INDEX IF NOT EXISTS institute_questions_import_idx ON institute_questions(import_id) WHERE import_id IS NOT NULL;

-- Question Bank stage 3 (2026-11-29): question sets. A set is a named group of the Institute's questions that
-- ELTNOY has approved, used later to build papers. Composite foreign keys keep a set and its questions inside one
-- Institute. Removing a question only stamps removed_at (the API role has no DELETE); adding it again clears it.
-- The trigger admits a question only while it is approved and the set is active.
CREATE UNIQUE INDEX IF NOT EXISTS institute_questions_id_institute_uidx ON institute_questions(id, institute_id);
CREATE TABLE IF NOT EXISTS institute_question_sets (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT institute_question_sets_id_institute_key UNIQUE (id, institute_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS institute_question_sets_name_uidx ON institute_question_sets(institute_id, lower(btrim(name)));
CREATE INDEX IF NOT EXISTS institute_question_sets_idx ON institute_question_sets(institute_id, status, updated_at DESC);
CREATE TABLE IF NOT EXISTS institute_question_set_items (
  set_id text NOT NULL,
  question_id text NOT NULL,
  institute_id text NOT NULL,
  position integer NOT NULL CHECK (position >= 1),
  added_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  PRIMARY KEY (set_id, question_id),
  FOREIGN KEY (set_id, institute_id) REFERENCES institute_question_sets(id, institute_id) ON DELETE CASCADE,
  FOREIGN KEY (question_id, institute_id) REFERENCES institute_questions(id, institute_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS institute_question_set_items_question_idx ON institute_question_set_items(question_id) WHERE removed_at IS NULL;
CREATE OR REPLACE FUNCTION institute_question_set_items_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM institute_question_sets s WHERE s.id = NEW.set_id AND s.institute_id = NEW.institute_id AND s.status = 'active') THEN
    RAISE EXCEPTION 'an archived question set cannot be changed';
  END IF;
  IF NEW.removed_at IS NULL AND (TG_OP = 'INSERT' OR OLD.removed_at IS NOT NULL)
     AND NOT EXISTS (SELECT 1 FROM institute_questions q WHERE q.id = NEW.question_id AND q.institute_id = NEW.institute_id AND q.moderation_status = 'approved') THEN
    RAISE EXCEPTION 'only questions approved by ELTNOY can be added to a question set';
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS institute_question_set_items_guard ON institute_question_set_items;
CREATE TRIGGER institute_question_set_items_guard BEFORE INSERT OR UPDATE ON institute_question_set_items
  FOR EACH ROW EXECUTE FUNCTION institute_question_set_items_guard();

-- Question Bank stage 4 (2026-11-29): section-based papers built from question sets. A paper is an editable plan
-- (sections drawing from the Institute's question sets); each generation is an immutable build holding a snapshot
-- of approved questions, with the answer key in its own column. One build per paper can be finalized, which also
-- finalizes the paper. Nothing is sent to ELTNOY (F-5 for papers is open).
CREATE TABLE IF NOT EXISTS institute_section_papers (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 10 AND 600),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 4000),
  sections_json jsonb NOT NULL CHECK (jsonb_typeof(sections_json) = 'array' AND jsonb_array_length(sections_json) BETWEEN 1 AND 10),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT institute_section_papers_id_institute_key UNIQUE (id, institute_id),
  CHECK ((status = 'final') = (finalized_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS institute_section_papers_idx ON institute_section_papers(institute_id, status, updated_at DESC);
CREATE TABLE IF NOT EXISTS institute_section_paper_builds (
  id text PRIMARY KEY,
  institute_id text NOT NULL,
  paper_id text NOT NULL,
  build_number integer NOT NULL CHECK (build_number > 0),
  plan_version integer NOT NULL CHECK (plan_version > 0),
  seed text NOT NULL CHECK (seed ~ '^[A-Za-z0-9-]{1,40}$'),
  rules_json jsonb NOT NULL CHECK (jsonb_typeof(rules_json) = 'object'),
  questions_json jsonb NOT NULL CHECK (jsonb_typeof(questions_json) = 'array'),
  answer_key_json jsonb NOT NULL CHECK (jsonb_typeof(answer_key_json) = 'array'),
  question_count integer NOT NULL CHECK (question_count BETWEEN 1 AND 500),
  total_marks numeric(8,2) NOT NULL CHECK (total_marks > 0),
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 10 AND 600),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final')),
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (paper_id, institute_id) REFERENCES institute_section_papers(id, institute_id) ON DELETE CASCADE,
  UNIQUE (paper_id, build_number),
  CHECK ((status = 'final') = (finalized_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS institute_section_paper_builds_final_uidx ON institute_section_paper_builds(paper_id) WHERE status = 'final';
CREATE OR REPLACE FUNCTION institute_section_paper_builds_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'institute_section_paper_builds rows are permanent';
  END IF;
  IF OLD.status <> 'draft' OR NEW.status <> 'final'
     OR NEW.questions_json IS DISTINCT FROM OLD.questions_json OR NEW.answer_key_json IS DISTINCT FROM OLD.answer_key_json
     OR NEW.rules_json IS DISTINCT FROM OLD.rules_json OR NEW.total_marks IS DISTINCT FROM OLD.total_marks
     OR NEW.question_count IS DISTINCT FROM OLD.question_count OR NEW.build_number IS DISTINCT FROM OLD.build_number
     OR NEW.seed IS DISTINCT FROM OLD.seed OR NEW.paper_id IS DISTINCT FROM OLD.paper_id OR NEW.institute_id IS DISTINCT FROM OLD.institute_id THEN
    RAISE EXCEPTION 'a paper build can only be finalized once and is otherwise unchangeable';
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS institute_section_paper_builds_guard ON institute_section_paper_builds;
CREATE TRIGGER institute_section_paper_builds_guard BEFORE UPDATE OR DELETE ON institute_section_paper_builds
  FOR EACH ROW EXECUTE FUNCTION institute_section_paper_builds_guard();

-- Results & Records (2026-11-29): a universal module for an Institute's results and official records
-- (scholarship, selection, competition, admission, examination, academic, award, scheme beneficiary, placement,
-- other). Records live in record lists (type + scheme / programme / event + session). D-02: the Institute prepares
-- and submits a list; an ELTNOY Super Admin approves, returns with a reason, or publishes it. Records change only
-- while their list is a draft or returned (trigger). Removing a record stamps removed_at (no DELETE grant).
-- The earlier examination results (institute_exam_results) are unchanged and keep their own flow.
CREATE TABLE IF NOT EXISTS institute_record_lists (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  record_type text NOT NULL CHECK (record_type IN ('scholarship_result', 'selection_list', 'competition_result', 'admission_result', 'examination_result',
    'academic_record', 'award', 'scheme_beneficiary', 'placement', 'other')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  session_label text NOT NULL CHECK (session_label ~ '^(FY )?[0-9]{4}-[0-9]{2}$'),
  department text NOT NULL DEFAULT '' CHECK (char_length(department) <= 80),
  exam_id text REFERENCES institute_exams(id) ON DELETE SET NULL,
  eligibility_criteria text NOT NULL DEFAULT '' CHECK (char_length(eligibility_criteria) <= 200),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'returned', 'approved', 'published')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  return_reason text NOT NULL DEFAULT '' CHECK (char_length(return_reason) <= 500),
  submitted_merit_id text,
  submitted_at timestamptz,
  decided_at timestamptz,
  decided_by text REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  published_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT institute_record_lists_id_institute_key UNIQUE (id, institute_id),
  CHECK ((status = 'published') = (published_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS institute_record_lists_name_uidx ON institute_record_lists(institute_id, record_type, lower(btrim(title)), session_label);
CREATE INDEX IF NOT EXISTS institute_record_lists_idx ON institute_record_lists(institute_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS institute_record_lists_review_idx ON institute_record_lists(status, submitted_at);
CREATE TABLE IF NOT EXISTS institute_records (
  id text PRIMARY KEY,
  institute_id text NOT NULL,
  list_id text NOT NULL,
  candidate_name text NOT NULL CHECK (char_length(btrim(candidate_name)) BETWEEN 2 AND 120),
  student_id text NOT NULL DEFAULT '' CHECK (char_length(student_id) <= 40),
  application_id text NOT NULL DEFAULT '' CHECK (char_length(application_id) <= 40),
  roll_number text NOT NULL DEFAULT '' CHECK (char_length(roll_number) <= 60),
  department text NOT NULL DEFAULT '' CHECK (char_length(department) <= 80),
  category text NOT NULL DEFAULT '' CHECK (char_length(category) <= 40),
  outcome text NOT NULL CHECK (outcome IN ('selected', 'not_selected', 'eligible', 'not_eligible', 'qualified', 'disqualified', 'winner', 'runner_up',
    'awarded', 'pass', 'fail', 'absent', 'pending', 'under_verification', 'withheld')),
  remarks text NOT NULL DEFAULT '' CHECK (char_length(remarks) <= 500),
  marks numeric(10,2) CHECK (marks IS NULL OR marks >= 0),
  max_marks numeric(10,2) CHECK (max_marks IS NULL OR max_marks > 0),
  percentage numeric(6,2) CHECK (percentage IS NULL OR percentage BETWEEN 0 AND 100),
  score numeric(12,2),
  grade text NOT NULL DEFAULT '' CHECK (char_length(grade) <= 10),
  selection_priority integer CHECK (selection_priority IS NULL OR selection_priority >= 1),
  selection_category text NOT NULL DEFAULT '' CHECK (char_length(selection_category) <= 80),
  amount numeric(14,2) CHECK (amount IS NULL OR amount >= 0),
  award_title text NOT NULL DEFAULT '' CHECK (char_length(award_title) <= 160),
  position_text text NOT NULL DEFAULT '' CHECK (char_length(position_text) <= 60),
  certificate_number text NOT NULL DEFAULT '' CHECK (char_length(certificate_number) <= 60),
  organization text NOT NULL DEFAULT '' CHECK (char_length(organization) <= 160),
  result_date date,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (list_id, institute_id) REFERENCES institute_record_lists(id, institute_id) ON DELETE CASCADE,
  CHECK (marks IS NULL OR max_marks IS NULL OR marks <= max_marks)
);
CREATE INDEX IF NOT EXISTS institute_records_list_idx ON institute_records(institute_id, list_id, created_at) WHERE removed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS institute_records_student_uidx ON institute_records(list_id, lower(student_id)) WHERE removed_at IS NULL AND student_id <> '';
CREATE UNIQUE INDEX IF NOT EXISTS institute_records_application_uidx ON institute_records(list_id, lower(application_id)) WHERE removed_at IS NULL AND application_id <> '';
CREATE UNIQUE INDEX IF NOT EXISTS institute_records_roll_uidx ON institute_records(list_id, lower(roll_number)) WHERE removed_at IS NULL AND roll_number <> '';
CREATE OR REPLACE FUNCTION institute_records_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM institute_record_lists l WHERE l.id = NEW.list_id AND l.institute_id = NEW.institute_id AND l.status IN ('draft', 'returned')) THEN
    RAISE EXCEPTION 'records can change only while their list is a draft or returned for correction';
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS institute_records_guard ON institute_records;
CREATE TRIGGER institute_records_guard BEFORE INSERT OR UPDATE ON institute_records
  FOR EACH ROW EXECUTE FUNCTION institute_records_guard();
CREATE TABLE IF NOT EXISTS institute_record_merit_lists (
  id text PRIMARY KEY,
  institute_id text NOT NULL,
  list_id text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  criterion text NOT NULL CHECK (criterion IN ('marks', 'percentage', 'score', 'selection_priority')),
  category_filter text NOT NULL DEFAULT '' CHECK (char_length(category_filter) <= 40),
  list_version integer NOT NULL CHECK (list_version > 0),
  entries_json jsonb NOT NULL CHECK (jsonb_typeof(entries_json) = 'array'),
  unranked_json jsonb NOT NULL CHECK (jsonb_typeof(unranked_json) = 'array'),
  ranked_count integer NOT NULL CHECK (ranked_count >= 0),
  tie_groups integer NOT NULL CHECK (tie_groups >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (list_id, institute_id) REFERENCES institute_record_lists(id, institute_id) ON DELETE CASCADE,
  UNIQUE (list_id, version)
);
CREATE TABLE IF NOT EXISTS institute_record_list_events (
  id text PRIMARY KEY,
  institute_id text NOT NULL,
  list_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('created', 'edited', 'record_added', 'record_edited', 'records_removed', 'imported', 'merit_generated',
    'submitted', 'withdrawn', 'approved', 'returned', 'published', 'exported')),
  actor_role text NOT NULL CHECK (actor_role IN ('institute', 'eltnoy')),
  from_status text NOT NULL DEFAULT '',
  to_status text NOT NULL DEFAULT '',
  record_count integer NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  detail text NOT NULL DEFAULT '' CHECK (char_length(detail) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (list_id, institute_id) REFERENCES institute_record_lists(id, institute_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS institute_record_list_events_idx ON institute_record_list_events(institute_id, created_at DESC);

-- Exam Attendance Management (2026-11-29): the current status of a candidate is their latest mark for an
-- examination; this index serves that lookup and the dashboard. Marks stay append-only (the API role may only
-- insert and read institute_attendance_logs).
CREATE INDEX IF NOT EXISTS institute_attendance_logs_current_idx ON institute_attendance_logs(institute_id, exam_id, roll_number, created_at DESC);

-- Settings & Support (2026-11-29). Additive. Builds on the existing institution document store
-- (institutionDocumentsMigration.sql), institute_verifications (AUTH-1), institute_profile_changes and
-- institute_support_tickets; no second document, verification, approval or helpdesk system.

-- 1. Document categories: the five verification documents, the Institution Recognition Certificate, and three
--    identity assets (logo, seal / stamp, digital signature). Same private, versioned, append-only store.
ALTER TABLE institution_documents DROP CONSTRAINT IF EXISTS institution_documents_category_check;
ALTER TABLE institution_documents ADD CONSTRAINT institution_documents_category_check CHECK (category IN (
  'Registration Certificate', 'PAN Card', 'Address Proof', 'Affiliation / Recognition Certificate',
  'Authorized Person’s ID Proof', 'Institution Recognition Certificate',
  'Institute Logo', 'Seal / Stamp', 'Digital Signature', 'Other Supporting Document'));

-- 2. Super Admin decisions on a document version, kept in the existing append-only review history:
--    under review, verified (optionally valid until a date) or rejected (a reason of at least 10 characters).
--    A row without a decision is a plain review note, as before.
ALTER TABLE institution_document_review_history ADD COLUMN IF NOT EXISTS decision text;
ALTER TABLE institution_document_review_history ADD COLUMN IF NOT EXISTS valid_till date;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institution_document_review_decision_check') THEN
    ALTER TABLE institution_document_review_history ADD CONSTRAINT institution_document_review_decision_check CHECK (
      (decision IS NULL AND valid_till IS NULL)
      OR (decision IN ('under_review', 'verified', 'rejected')
          AND (decision = 'verified' OR valid_till IS NULL)
          AND (decision <> 'rejected' OR char_length(btrim(reviewer_remarks)) >= 10)));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS institution_document_review_decisions_idx
  ON institution_document_review_history(version_id, reviewed_at DESC) WHERE decision IS NOT NULL;

-- 3. Institute verification certificates: issued by a Super Admin only for an institutionally verified,
--    unsuspended Institute; one valid certificate per Institute; revocation needs a reason and is final.
--    The public check by certificate code shows only the name, status and dates kept here.
CREATE TABLE IF NOT EXISTS institute_verification_certificates (
  id text PRIMARY KEY,
  certificate_code text NOT NULL UNIQUE CHECK (certificate_code ~ '^ELT-CERT-[0-9]{4}-[0-9A-F]{10}$'),
  institute_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  institute_name text NOT NULL CHECK (char_length(btrim(institute_name)) BETWEEN 2 AND 150),
  institute_login_id text NOT NULL CHECK (char_length(btrim(institute_login_id)) BETWEEN 1 AND 100),
  issued_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  issued_at timestamptz NOT NULL DEFAULT now(),
  valid_till date NOT NULL,
  status text NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'revoked')),
  revoked_at timestamptz,
  revoked_by text REFERENCES users(id) ON DELETE RESTRICT,
  revoke_reason text NOT NULL DEFAULT '' CHECK (char_length(revoke_reason) <= 500),
  CHECK ((status = 'valid' AND revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason = '')
      OR (status = 'revoked' AND revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND char_length(btrim(revoke_reason)) >= 10))
);
CREATE UNIQUE INDEX IF NOT EXISTS institute_verification_certificates_one_valid_idx
  ON institute_verification_certificates(institute_id) WHERE status = 'valid';
CREATE INDEX IF NOT EXISTS institute_verification_certificates_institute_idx
  ON institute_verification_certificates(institute_id, issued_at DESC);
CREATE OR REPLACE FUNCTION protect_institute_verification_certificates()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'verification certificates cannot be deleted';
  END IF;
  IF OLD.status = 'revoked' THEN
    RAISE EXCEPTION 'a revoked verification certificate is final';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.certificate_code IS DISTINCT FROM OLD.certificate_code
     OR NEW.institute_id IS DISTINCT FROM OLD.institute_id OR NEW.institute_name IS DISTINCT FROM OLD.institute_name
     OR NEW.institute_login_id IS DISTINCT FROM OLD.institute_login_id OR NEW.issued_by IS DISTINCT FROM OLD.issued_by
     OR NEW.issued_at IS DISTINCT FROM OLD.issued_at OR NEW.valid_till IS DISTINCT FROM OLD.valid_till THEN
    RAISE EXCEPTION 'verification certificate details are immutable';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS institute_verification_certificates_protect ON institute_verification_certificates;
CREATE TRIGGER institute_verification_certificates_protect
  BEFORE UPDATE OR DELETE ON institute_verification_certificates
  FOR EACH ROW EXECUTE FUNCTION protect_institute_verification_certificates();
DROP TRIGGER IF EXISTS institute_verification_certificates_no_truncate ON institute_verification_certificates;
CREATE TRIGGER institute_verification_certificates_no_truncate
  BEFORE TRUNCATE ON institute_verification_certificates
  FOR EACH STATEMENT EXECUTE FUNCTION protect_institute_verification_certificates();

-- 4. Compliance & approvals: append-only records written by a Super Admin. The current status of a category
--    is its latest record; a category without records is "not assessed". Never seeded.
CREATE TABLE IF NOT EXISTS institute_compliance_records (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category text NOT NULL CHECK (category IN ('institute_registration', 'affiliation_recognition', 'examination_conduct',
    'data_privacy', 'security_access', 'financial_payment')),
  status text NOT NULL CHECK (status IN ('compliant', 'pending', 'under_review', 'approved', 'rejected', 'expired')),
  valid_till date,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 10 AND 500),
  decided_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decided_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_till IS NULL OR status IN ('compliant', 'approved'))
);
CREATE INDEX IF NOT EXISTS institute_compliance_records_idx
  ON institute_compliance_records(institute_id, category, decided_at DESC);

-- 5. Support tickets: the existing (unused) table gains the five statuses, more categories and a conversation.
--    Status is set by ELTNOY support; an Institute reply reopens a waiting or resolved ticket; closed is final.
ALTER TABLE institute_support_tickets DROP CONSTRAINT IF EXISTS institute_support_tickets_status_check;
UPDATE institute_support_tickets SET status = 'waiting_for_institute' WHERE status = 'pending';
ALTER TABLE institute_support_tickets ADD CONSTRAINT institute_support_tickets_status_check
  CHECK (status IN ('open', 'in_progress', 'waiting_for_institute', 'resolved', 'closed'));
ALTER TABLE institute_support_tickets DROP CONSTRAINT IF EXISTS institute_support_tickets_category_check;
ALTER TABLE institute_support_tickets ADD CONSTRAINT institute_support_tickets_category_check
  CHECK (category IN ('Verification', 'Documents', 'Certificates', 'Payment', 'Access', 'Examination', 'Technical', 'Compliance', 'Other'));
CREATE UNIQUE INDEX IF NOT EXISTS institute_support_tickets_owner_idx ON institute_support_tickets(id, institute_id);
CREATE UNIQUE INDEX IF NOT EXISTS institute_support_tickets_code_idx ON institute_support_tickets(ticket_code);
CREATE INDEX IF NOT EXISTS institute_support_tickets_queue_idx ON institute_support_tickets(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS institute_support_messages (
  id text PRIMARY KEY,
  ticket_id text NOT NULL,
  institute_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('reply', 'status')),
  author_side text NOT NULL CHECK (author_side IN ('institute', 'support')),
  author_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 4000),
  status_after text CHECK (status_after IS NULL OR status_after IN ('open', 'in_progress', 'waiting_for_institute', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'reply' AND char_length(btrim(body)) >= 2) OR (kind = 'status' AND status_after IS NOT NULL AND author_side = 'support')),
  FOREIGN KEY (ticket_id, institute_id) REFERENCES institute_support_tickets(id, institute_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS institute_support_messages_ticket_idx ON institute_support_messages(ticket_id, created_at);

CREATE TABLE IF NOT EXISTS institute_support_attachments (
  id text PRIMARY KEY,
  ticket_id text NOT NULL,
  institute_id text NOT NULL,
  uploaded_side text NOT NULL CHECK (uploaded_side IN ('institute', 'support')),
  uploaded_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  storage_key text NOT NULL UNIQUE CHECK (storage_key ~ '^[0-9a-f-]{36}$'),
  detected_media_type text NOT NULL CHECK (detected_media_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (ticket_id, institute_id) REFERENCES institute_support_tickets(id, institute_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS institute_support_attachments_ticket_idx ON institute_support_attachments(ticket_id, created_at);

-- 6. Identity & registration: details beyond the account row. Written only when a Super Admin approves an
--    institute_profile_changes request (the existing review workflow), never directly by the Institute.
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS institute_type text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS recognition_authority text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS registration_date date;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS authorized_person_name text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS authorized_person_designation text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institute_profile_changes_identity_check') THEN
    ALTER TABLE institute_profile_changes ADD CONSTRAINT institute_profile_changes_identity_check CHECK (
      (institute_type IS NULL OR char_length(btrim(institute_type)) BETWEEN 2 AND 80)
      AND (recognition_authority IS NULL OR char_length(btrim(recognition_authority)) BETWEEN 2 AND 150)
      AND (authorized_person_name IS NULL OR char_length(btrim(authorized_person_name)) BETWEEN 2 AND 120)
      AND (authorized_person_designation IS NULL OR char_length(btrim(authorized_person_designation)) BETWEEN 2 AND 120));
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS institute_identity_profiles (
  institute_id text PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  institute_type text NOT NULL DEFAULT '' CHECK (char_length(institute_type) <= 80),
  recognition_authority text NOT NULL DEFAULT '' CHECK (char_length(recognition_authority) <= 150),
  registration_date date,
  authorized_person_name text NOT NULL DEFAULT '' CHECK (char_length(authorized_person_name) <= 120),
  authorized_person_designation text NOT NULL DEFAULT '' CHECK (char_length(authorized_person_designation) <= 120),
  source_change_id text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Support contact and help resources shown to Institutes, set by a Super Admin. One row. The e-mail address
--    starts as the one the Settings & Support screen already showed; phone and links start empty (not shown).
CREATE TABLE IF NOT EXISTS platform_support_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  support_email text NOT NULL DEFAULT '' CHECK (support_email = '' OR (char_length(support_email) <= 254 AND support_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  support_phone text NOT NULL DEFAULT '' CHECK (support_phone = '' OR support_phone ~ '^\+?[0-9][0-9 -]{6,19}$'),
  faq_url text NOT NULL DEFAULT '' CHECK (faq_url = '' OR (char_length(faq_url) <= 300 AND faq_url ~ '^https://')),
  guides_url text NOT NULL DEFAULT '' CHECK (guides_url = '' OR (char_length(guides_url) <= 300 AND guides_url ~ '^https://')),
  videos_url text NOT NULL DEFAULT '' CHECK (videos_url = '' OR (char_length(videos_url) <= 300 AND videos_url ~ '^https://')),
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO platform_support_settings (id, support_email) VALUES (1, 'support@eltnoy.com') ON CONFLICT (id) DO NOTHING;

-- My Institute profile management (2026-11-29). Builds on the existing institute_profile_changes review (no second
-- approval table). Requests now carry only the changed fields: requested_values (new) and current_values (the approved
-- values when submitted, used to refuse a stale approval). The approved profile changes only on Super Admin approval.
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS affiliation_details text NOT NULL DEFAULT '' CHECK (char_length(affiliation_details) <= 300);
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS state text NOT NULL DEFAULT '' CHECK (char_length(state) <= 60);
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS district text NOT NULL DEFAULT '' CHECK (char_length(district) <= 60);
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS pin_code text NOT NULL DEFAULT '' CHECK (pin_code = '' OR pin_code ~ '^[1-9][0-9]{5}$');
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS official_phone text NOT NULL DEFAULT '' CHECK (official_phone = '' OR official_phone ~ '^\+?[0-9][0-9 -]{6,19}$');
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS head_name text NOT NULL DEFAULT '' CHECK (char_length(head_name) <= 120);
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS head_designation text NOT NULL DEFAULT '' CHECK (char_length(head_designation) <= 120);
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS authorized_person_email text NOT NULL DEFAULT '' CHECK (char_length(authorized_person_email) <= 254);
ALTER TABLE institute_identity_profiles ADD COLUMN IF NOT EXISTS authorized_person_phone text NOT NULL DEFAULT '' CHECK (authorized_person_phone = '' OR authorized_person_phone ~ '^\+?[0-9][0-9 -]{6,19}$');

-- Field-level requests: the legacy full-profile columns stay for earlier rows; new rows leave them empty.
ALTER TABLE institute_profile_changes ALTER COLUMN display_name DROP NOT NULL;
ALTER TABLE institute_profile_changes ALTER COLUMN contact_email DROP NOT NULL;
ALTER TABLE institute_profile_changes ALTER COLUMN registration_number DROP NOT NULL;
ALTER TABLE institute_profile_changes ALTER COLUMN registered_address DROP NOT NULL;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS request_number text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS fields text[];
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS current_values jsonb;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS requested_values jsonb;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS submitted_by text REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS rejection_reason text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS clarification_message text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS clarification_response text;
ALTER TABLE institute_profile_changes ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE institute_profile_changes DROP CONSTRAINT IF EXISTS institute_profile_changes_status_check;
ALTER TABLE institute_profile_changes ADD CONSTRAINT institute_profile_changes_status_check
  CHECK (status IN ('pending', 'under_review', 'clarification_required', 'approved', 'rejected', 'withdrawn'));
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institute_profile_changes_request_shape_check') THEN
    ALTER TABLE institute_profile_changes ADD CONSTRAINT institute_profile_changes_request_shape_check CHECK (
      request_number IS NULL
      OR (request_number ~ '^PRQ-[0-9]{4}-[0-9A-F]{8}$'
          AND cardinality(fields) BETWEEN 1 AND 30
          AND jsonb_typeof(requested_values) = 'object' AND jsonb_typeof(current_values) = 'object'
          AND char_length(btrim(reason)) BETWEEN 10 AND 1000
          AND (rejection_reason IS NULL OR char_length(btrim(rejection_reason)) BETWEEN 10 AND 1000)
          AND (clarification_message IS NULL OR char_length(btrim(clarification_message)) BETWEEN 10 AND 1000)
          AND (clarification_response IS NULL OR char_length(btrim(clarification_response)) BETWEEN 10 AND 1000)
          AND (status <> 'rejected' OR rejection_reason IS NOT NULL)));
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS institute_profile_changes_number_idx ON institute_profile_changes(request_number) WHERE request_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS institute_profile_changes_owner_idx ON institute_profile_changes(id, institute_id);
-- One open request per Institute (pending, under review or waiting for clarification) instead of one pending one.
DROP INDEX IF EXISTS institute_profile_changes_pending_idx;
CREATE UNIQUE INDEX IF NOT EXISTS institute_profile_changes_open_idx ON institute_profile_changes(institute_id)
  WHERE status IN ('pending', 'under_review', 'clarification_required');

-- Append-only timeline of every request (submission, review steps, clarification, decision).
CREATE TABLE IF NOT EXISTS institute_profile_change_events (
  id text PRIMARY KEY,
  change_id text NOT NULL,
  institute_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('submitted', 'under_review', 'clarification_requested', 'clarification_responded',
    'document_added', 'approved', 'rejected', 'withdrawn')),
  actor_side text NOT NULL CHECK (actor_side IN ('institute', 'eltnoy')),
  actor_id text REFERENCES users(id) ON DELETE SET NULL,
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (change_id, institute_id) REFERENCES institute_profile_changes(id, institute_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS institute_profile_change_events_idx ON institute_profile_change_events(change_id, created_at);

-- Supporting documents of a request: same private store and upload switch as institution documents.
CREATE TABLE IF NOT EXISTS institute_profile_change_documents (
  id text PRIMARY KEY,
  change_id text NOT NULL,
  institute_id text NOT NULL,
  uploaded_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  storage_key text NOT NULL UNIQUE CHECK (storage_key ~ '^[0-9a-f-]{36}$'),
  detected_media_type text NOT NULL CHECK (detected_media_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (change_id, institute_id) REFERENCES institute_profile_changes(id, institute_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS institute_profile_change_documents_idx ON institute_profile_change_documents(change_id, created_at);

-- In-app notifications (approved channel; no SMS or e-mail). One row per recipient; only read_at changes.
-- Titles and bodies hold request numbers and statuses, never contacts or document contents.
CREATE TABLE IF NOT EXISTS portal_notifications (
  id text PRIMARY KEY,
  recipient_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind ~ '^[a-z][a-z0-9_.]{2,60}$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 500),
  section text NOT NULL DEFAULT '' CHECK (char_length(section) <= 60),
  resource_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX IF NOT EXISTS portal_notifications_recipient_idx ON portal_notifications(recipient_id, created_at DESC);

-- Earlier open requests held a whole-profile snapshot. Convert each still-pending one to a field-level request that
-- contains only the fields that differ from the approved profile (re-runnable: only rows without a request number).
-- A snapshot that changes nothing is closed as withdrawn (it could not change the profile).
WITH legacy AS (
  SELECT c.id, c.created_at,
    jsonb_strip_nulls(jsonb_build_object(
      'instituteName', CASE WHEN c.display_name IS DISTINCT FROM u.display_name THEN c.display_name END,
      'contactEmail', CASE WHEN lower(c.contact_email) IS DISTINCT FROM lower(u.contact_email) THEN c.contact_email END,
      'registrationNumber', CASE WHEN c.registration_number IS DISTINCT FROM u.registration_number THEN c.registration_number END,
      'registeredAddress', CASE WHEN c.registered_address IS DISTINCT FROM u.registered_address THEN c.registered_address END,
      'website', CASE WHEN COALESCE(c.website, '') IS DISTINCT FROM COALESCE(u.website, '') THEN COALESCE(c.website, '') END,
      'instituteType', CASE WHEN c.institute_type IS NOT NULL AND c.institute_type IS DISTINCT FROM p.institute_type THEN c.institute_type END,
      'recognitionAuthority', CASE WHEN c.recognition_authority IS NOT NULL AND c.recognition_authority IS DISTINCT FROM p.recognition_authority THEN c.recognition_authority END,
      'registrationDate', CASE WHEN c.registration_date IS NOT NULL AND c.registration_date IS DISTINCT FROM p.registration_date THEN to_char(c.registration_date, 'YYYY-MM-DD') END,
      'authorizedPersonName', CASE WHEN c.authorized_person_name IS NOT NULL AND c.authorized_person_name IS DISTINCT FROM p.authorized_person_name THEN c.authorized_person_name END,
      'authorizedPersonDesignation', CASE WHEN c.authorized_person_designation IS NOT NULL AND c.authorized_person_designation IS DISTINCT FROM p.authorized_person_designation THEN c.authorized_person_designation END
    )) AS requested,
    jsonb_build_object(
      'instituteName', COALESCE(u.display_name, ''), 'contactEmail', COALESCE(u.contact_email, ''), 'registrationNumber', COALESCE(u.registration_number, ''),
      'registeredAddress', COALESCE(u.registered_address, ''), 'website', COALESCE(u.website, ''), 'instituteType', COALESCE(p.institute_type, ''),
      'recognitionAuthority', COALESCE(p.recognition_authority, ''), 'registrationDate', COALESCE(to_char(p.registration_date, 'YYYY-MM-DD'), ''),
      'authorizedPersonName', COALESCE(p.authorized_person_name, ''), 'authorizedPersonDesignation', COALESCE(p.authorized_person_designation, '')
    ) AS approved
  FROM institute_profile_changes c
  JOIN users u ON u.id = c.institute_id
  LEFT JOIN institute_identity_profiles p ON p.institute_id = c.institute_id
  WHERE c.status = 'pending' AND c.request_number IS NULL
)
UPDATE institute_profile_changes c SET
  request_number = CASE WHEN l.requested = '{}'::jsonb THEN NULL ELSE 'PRQ-' || to_char(l.created_at, 'YYYY') || '-' || upper(substr(md5(c.id), 1, 8)) END,
  fields = CASE WHEN l.requested = '{}'::jsonb THEN NULL ELSE ARRAY(SELECT jsonb_object_keys(l.requested)) END,
  requested_values = CASE WHEN l.requested = '{}'::jsonb THEN NULL ELSE l.requested END,
  current_values = CASE WHEN l.requested = '{}'::jsonb THEN NULL ELSE (SELECT jsonb_object_agg(k, l.approved -> k) FROM jsonb_object_keys(l.requested) AS k) END,
  reason = CASE WHEN l.requested = '{}'::jsonb THEN NULL ELSE 'Submitted before field-level profile requests; converted automatically.' END,
  status = CASE WHEN l.requested = '{}'::jsonb THEN 'withdrawn' ELSE c.status END,
  updated_at = now()
FROM legacy l WHERE l.id = c.id;

-- My Website (2026-11-30): one public website per Institute, rendered by ONE shared template at eltnoy.com/i/<slug>
-- (subdomains need wildcard DNS, TLS and an nginx block; not configured). A Super Admin approves activation and every
-- username change, and may suspend a site. Profile facts (name, address, contacts) come from the approved profile;
-- the site stores only presentation (title, tagline, about, links, images) and the Institute's own notices.
CREATE TABLE IF NOT EXISTS institute_websites (
  institute_id text PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  slug text CHECK (slug IS NULL OR (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' AND slug !~ '--')),
  requested_slug text CHECK (requested_slug IS NULL OR (requested_slug ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' AND requested_slug !~ '--')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'active', 'rejected', 'suspended')),
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 120),
  tagline text NOT NULL DEFAULT '' CHECK (char_length(tagline) <= 200),
  about text NOT NULL DEFAULT '' CHECK (char_length(about) <= 5000),
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(social_links) = 'object'),
  important_links jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(important_links) = 'array' AND jsonb_array_length(important_links) <= 10),
  show_sections jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(show_sections) = 'object'),
  status_reason text NOT NULL DEFAULT '' CHECK (char_length(status_reason) <= 500),
  reviewed_by text REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  activated_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'active' OR slug IS NOT NULL),
  CHECK (slug IS NULL OR requested_slug IS NULL OR slug <> requested_slug)
);
-- A username is unique across live and requested usernames of every Institute (a trigger checks the cross pair).
CREATE UNIQUE INDEX IF NOT EXISTS institute_websites_slug_idx ON institute_websites(slug) WHERE slug IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS institute_websites_requested_slug_idx ON institute_websites(requested_slug) WHERE requested_slug IS NOT NULL;
CREATE OR REPLACE FUNCTION institute_websites_unique_username()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.slug IS NOT NULL AND EXISTS (SELECT 1 FROM institute_websites w WHERE w.institute_id <> NEW.institute_id AND w.requested_slug = NEW.slug) THEN
    RAISE EXCEPTION 'website username % is already requested by another institute', NEW.slug USING ERRCODE = 'unique_violation';
  END IF;
  IF NEW.requested_slug IS NOT NULL AND EXISTS (SELECT 1 FROM institute_websites w WHERE w.institute_id <> NEW.institute_id AND w.slug = NEW.requested_slug) THEN
    RAISE EXCEPTION 'website username % is already in use', NEW.requested_slug USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS institute_websites_unique_username ON institute_websites;
CREATE TRIGGER institute_websites_unique_username BEFORE INSERT OR UPDATE OF slug, requested_slug ON institute_websites
  FOR EACH ROW EXECUTE FUNCTION institute_websites_unique_username();

-- Website images (logo, banner, gallery): the same private store and upload switch; served publicly only while the
-- site is active. Removal is a soft flag so history stays.
CREATE TABLE IF NOT EXISTS institute_website_media (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES institute_websites(institute_id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('logo', 'banner', 'gallery')),
  storage_key text NOT NULL UNIQUE CHECK (storage_key ~ '^[0-9a-f-]{36}$'),
  detected_media_type text NOT NULL CHECK (detected_media_type IN ('image/jpeg', 'image/png')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz
);
CREATE INDEX IF NOT EXISTS institute_website_media_idx ON institute_website_media(institute_id, kind, created_at DESC) WHERE removed_at IS NULL;

-- The Institute's own website notices. Shown publicly only while published and while the site is active.
CREATE TABLE IF NOT EXISTS institute_website_notices (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES institute_websites(institute_id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 4 AND 160),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 3000),
  link_url text NOT NULL DEFAULT '' CHECK (link_url = '' OR (char_length(link_url) <= 300 AND link_url ~ '^https://')),
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT is_published OR published_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS institute_website_notices_idx ON institute_website_notices(institute_id, created_at DESC);

-- Append-only website history (username requests, Super Admin decisions, suspensions).
CREATE TABLE IF NOT EXISTS institute_website_events (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES institute_websites(institute_id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN (
    'username_requested', 'activation_requested', 'approved', 'rejected', 'suspended', 'restored', 'unpublished',
    'published', 'under_review', 'changes_requested', 'reactivated', 'version_rolled_back',
    'custom_domain_requested', 'custom_domain_approved', 'custom_domain_rejected',
    'branding_removal_requested', 'branding_removed', 'branding_removal_rejected'
  )),
  actor_side text NOT NULL CHECK (actor_side IN ('institute', 'eltnoy')),
  actor_id text REFERENCES users(id) ON DELETE SET NULL,
  slug text,
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institute_website_events_idx ON institute_website_events(institute_id, created_at DESC);
