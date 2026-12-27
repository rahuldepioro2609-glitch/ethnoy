-- ELTNOY MCQCast Studio (Additive & Idempotent)
-- Standalone-ready module (MCQCast · Powered by ELTNOY Technology):
-- 3x30 min free trial, ₹199 = 108,000 sec (30 hrs) recharge, YouTube Live embed,
-- Facebook-style Teacher Channel Page with Student Subscribe/Follow,
-- local recording (with optional compressed cloud storage add-on),
-- auto test series + PDF notes marketplace (10% platform commission, ₹1,000 min payout).

CREATE TABLE IF NOT EXISTS mcq_studio_wallets (
  user_id text PRIMARY KEY,
  free_trials_remaining integer NOT NULL DEFAULT 3 CHECK (free_trials_remaining >= 0),
  free_trial_minutes integer NOT NULL DEFAULT 30 CHECK (free_trial_minutes > 0),
  credits_minutes integer NOT NULL DEFAULT 0 CHECK (credits_minutes >= 0),
  credits_seconds integer NOT NULL DEFAULT 0 CHECK (credits_seconds >= 0),
  earnings_paise integer NOT NULL DEFAULT 0 CHECK (earnings_paise >= 0),
  paid_out_paise integer NOT NULL DEFAULT 0 CHECK (paid_out_paise >= 0),
  total_sessions_completed integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mcq_studio_wallets
  ADD COLUMN IF NOT EXISTS credits_seconds integer NOT NULL DEFAULT 0 CHECK (credits_seconds >= 0);
ALTER TABLE mcq_studio_wallets
  ADD COLUMN IF NOT EXISTS earnings_paise integer NOT NULL DEFAULT 0 CHECK (earnings_paise >= 0);
ALTER TABLE mcq_studio_wallets
  ADD COLUMN IF NOT EXISTS paid_out_paise integer NOT NULL DEFAULT 0 CHECK (paid_out_paise >= 0);
ALTER TABLE mcq_studio_wallets
  ADD COLUMN IF NOT EXISTS storage_quota_bytes bigint NOT NULL DEFAULT 0 CHECK (storage_quota_bytes >= 0);
ALTER TABLE mcq_studio_wallets
  ADD COLUMN IF NOT EXISTS storage_used_bytes bigint NOT NULL DEFAULT 0 CHECK (storage_used_bytes >= 0);

UPDATE mcq_studio_wallets
   SET credits_seconds = credits_minutes * 60
 WHERE credits_seconds = 0 AND credits_minutes > 0;

CREATE TABLE IF NOT EXISTS mcq_studio_sessions (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  teacher_name text NOT NULL DEFAULT 'Educator',
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '',
  youtube_url text,
  youtube_video_id text,
  theme_key text NOT NULL DEFAULT 'emerald',
  ticker_text text NOT NULL DEFAULT '',
  timer_seconds integer NOT NULL DEFAULT 30,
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

ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS theme_key text NOT NULL DEFAULT 'emerald';
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS ticker_text text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS timer_seconds integer NOT NULL DEFAULT 30;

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
  platform_commission_percent integer NOT NULL DEFAULT 10 CHECK (platform_commission_percent BETWEEN 0 AND 100),
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mcq_studio_test_series
  ALTER COLUMN platform_commission_percent SET DEFAULT 10;

CREATE TABLE IF NOT EXISTS mcq_studio_notes (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES mcq_studio_sessions(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  file_url text NOT NULL,
  price_paise integer NOT NULL DEFAULT 0 CHECK (price_paise >= 0),
  platform_commission_percent integer NOT NULL DEFAULT 10 CHECK (platform_commission_percent BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mcq_studio_notes
  ALTER COLUMN platform_commission_percent SET DEFAULT 10;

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

-- Facebook-style Teacher Channel Pages
CREATE TABLE IF NOT EXISTS mcq_studio_channels (
  user_id text PRIMARY KEY,
  handle text NOT NULL UNIQUE,
  channel_name text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  youtube_channel_url text,
  youtube_live_url text,
  youtube_live_video_id text,
  banner_tagline text NOT NULL DEFAULT '',
  accent_color text NOT NULL DEFAULT '#0F172A',
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_channels_public
  ON mcq_studio_channels (is_public, updated_at DESC);

-- Student Subscribe / Follow (soft status toggle; no DELETE grant needed)
CREATE TABLE IF NOT EXISTS mcq_studio_channel_followers (
  channel_user_id text NOT NULL REFERENCES mcq_studio_channels(user_id) ON DELETE CASCADE,
  follower_user_id text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unfollowed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_user_id, follower_user_id)
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_followers_channel
  ON mcq_studio_channel_followers (channel_user_id, status);

-- Teacher Earnings Payout Requests (Minimum ₹1,000 = 100,000 paise)
CREATE TABLE IF NOT EXISTS mcq_studio_payout_requests (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  amount_paise integer NOT NULL CHECK (amount_paise >= 100000),
  payout_method text NOT NULL DEFAULT 'upi' CHECK (payout_method IN ('upi', 'bank')),
  upi_id text,
  bank_account_holder text,
  bank_account_number text,
  bank_ifsc text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'rejected')),
  admin_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_payouts_teacher
  ON mcq_studio_payout_requests (teacher_id, created_at DESC);

-- Cloud Video Storage Add-on Orders (10 GB / 50 GB / 200 GB)
CREATE TABLE IF NOT EXISTS mcq_studio_storage_orders (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  pack_code text NOT NULL,
  gb integer NOT NULL CHECK (gb > 0),
  bytes bigint NOT NULL CHECK (bytes > 0),
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  utr_number text,
  status text NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_storage_orders_teacher
  ON mcq_studio_storage_orders (teacher_id, created_at DESC);

-- Compressed Cloud Class Recordings (streamed to students on Channel Page & Recordings tab)
CREATE TABLE IF NOT EXISTS mcq_studio_recordings (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  teacher_name text NOT NULL DEFAULT 'Educator',
  session_id text REFERENCES mcq_studio_sessions(id) ON DELETE SET NULL,
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  storage_key text NOT NULL UNIQUE,
  mime_type text NOT NULL DEFAULT 'video/webm',
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  original_size_bytes bigint NOT NULL DEFAULT 0 CHECK (original_size_bytes >= 0),
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  compression_preset text NOT NULL DEFAULT 'auto-vp9-450k',
  is_public boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_recordings_teacher
  ON mcq_studio_recordings (teacher_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_recordings_public
  ON mcq_studio_recordings (is_public, status, created_at DESC);

-- Dedicated MCQCast Teacher Accounts & Admin Approval Workflow (Phase 3)
CREATE TABLE IF NOT EXISTS mcq_studio_teachers (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  channel_name text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  bio text NOT NULL DEFAULT '',
  email_verified boolean NOT NULL DEFAULT false,
  email_verified_at timestamptz,
  aadhaar_last4 text NOT NULL DEFAULT '',
  aadhaar_hash text NOT NULL DEFAULT '',
  aadhaar_name text NOT NULL DEFAULT '',
  kyc_consent_at timestamptz,
  status text NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'rejected')),
  admin_note text NOT NULL DEFAULT '',
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS aadhaar_last4 text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS aadhaar_hash text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS aadhaar_name text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS kyc_consent_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_mcq_studio_teachers_status
  ON mcq_studio_teachers (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_teachers_aadhaar_hash
  ON mcq_studio_teachers (aadhaar_hash)
  WHERE aadhaar_hash <> '';

CREATE TABLE IF NOT EXISTS mcq_studio_teacher_email_otps (
  id text PRIMARY KEY,
  email text NOT NULL,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  verification_token_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_teacher_email_otps_email
  ON mcq_studio_teacher_email_otps (email, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_teacher_sessions (
  token_hash text PRIMARY KEY,
  teacher_id text NOT NULL REFERENCES mcq_studio_teachers(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mcq_studio_wallets
  ADD COLUMN IF NOT EXISTS wallet2_test_paise integer NOT NULL DEFAULT 0 CHECK (wallet2_test_paise >= 0);

-- Dedicated MCQCast Student Accounts (Email-only signup, 5 free tests, ₹200/month test pass)
CREATE TABLE IF NOT EXISTS mcq_studio_students (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  free_tests_remaining integer NOT NULL DEFAULT 5 CHECK (free_tests_remaining >= 0),
  pass_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcq_studio_student_sessions (
  token_hash text PRIMARY KEY,
  student_id text NOT NULL REFERENCES mcq_studio_students(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_student_sessions_student
  ON mcq_studio_student_sessions (student_id, expires_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_student_pass_orders (
  id text PRIMARY KEY,
  student_id text NOT NULL REFERENCES mcq_studio_students(id) ON DELETE CASCADE,
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  days integer NOT NULL DEFAULT 30 CHECK (days > 0),
  utr_number text,
  status text NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_student_pass_orders_student
  ON mcq_studio_student_pass_orders (student_id, created_at DESC);

-- Ledger tracking each student test attempt and academy Wallet 2 revenue credit
CREATE TABLE IF NOT EXISTS mcq_studio_student_test_ledger (
  id text PRIMARY KEY,
  student_id text NOT NULL,
  test_series_id text NOT NULL,
  teacher_id text NOT NULL,
  is_free_trial boolean NOT NULL DEFAULT false,
  academy_share_paise integer NOT NULL DEFAULT 0 CHECK (academy_share_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_test_ledger_teacher
  ON mcq_studio_student_test_ledger (teacher_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_teacher_sessions_teacher
  ON mcq_studio_teacher_sessions (teacher_id, expires_at DESC);

-- Simple Institute / Teacher Registration (First/Last Name, Address, Institute Logo - no Aadhaar required)
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS first_name text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS last_name text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_teachers
  ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '';

ALTER TABLE mcq_studio_channels
  ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '';

-- Student Email OTP Verification + Optional Password Setup
ALTER TABLE mcq_studio_students
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE mcq_studio_students
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE TABLE IF NOT EXISTS mcq_studio_student_email_otps (
  id text PRIMARY KEY,
  email text NOT NULL,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  verification_token_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_student_email_otps_email
  ON mcq_studio_student_email_otps (email, created_at DESC);

-- Phase 1 Test Series Ledger Upgrade: Score, Accuracy, Time Taken, Rank & Wallet 2 Deduplication
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS student_name text NOT NULL DEFAULT 'Student';
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS score integer NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS total_questions integer NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS percentage integer NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS time_taken_seconds integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_mcq_studio_test_ledger_leaderboard
  ON mcq_studio_student_test_ledger (test_series_id, score DESC, time_taken_seconds ASC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_test_ledger_student_test
  ON mcq_studio_student_test_ledger (student_id, test_series_id, created_at DESC);

-- Phase 2 CBT Test Series: Custom Exam Duration, Marks/Question, Negative Marking & Student Attempt History
ALTER TABLE mcq_studio_test_series
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0);
ALTER TABLE mcq_studio_test_series
  ADD COLUMN IF NOT EXISTS marks_per_question numeric(6,2) NOT NULL DEFAULT 1 CHECK (marks_per_question > 0);
ALTER TABLE mcq_studio_test_series
  ADD COLUMN IF NOT EXISTS negative_marks numeric(6,2) NOT NULL DEFAULT 0 CHECK (negative_marks >= 0);

ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS marks_obtained numeric(8,2) NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS max_marks numeric(8,2) NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS correct_count integer NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS wrong_count integer NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_student_test_ledger
  ADD COLUMN IF NOT EXISTS skipped_count integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_mcq_studio_test_ledger_student_history
  ON mcq_studio_student_test_ledger (student_id, created_at DESC);

-- Phase 3: Teacher Question Bank (Folders + Reusable Saved Questions) & PDF Mart
CREATE TABLE IF NOT EXISTS mcq_studio_question_folders (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  name text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_question_folders_teacher
  ON mcq_studio_question_folders (teacher_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_bank_questions (
  id text PRIMARY KEY,
  folder_id text NOT NULL REFERENCES mcq_studio_question_folders(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  question_text text NOT NULL,
  options_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  correct_index integer NOT NULL DEFAULT 0 CHECK (correct_index >= 0 AND correct_index <= 5),
  explanation text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_bank_questions_folder
  ON mcq_studio_bank_questions (folder_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_bank_questions_teacher
  ON mcq_studio_bank_questions (teacher_id, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_pdf_mart (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '',
  file_url text NOT NULL,
  default_price_paise integer NOT NULL DEFAULT 0 CHECK (default_price_paise >= 0),
  platform_commission_percent integer NOT NULL DEFAULT 10 CHECK (platform_commission_percent BETWEEN 0 AND 100),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_pdf_mart_teacher
  ON mcq_studio_pdf_mart (teacher_id, created_at DESC);

-- Phase 4: MCQ Bank Metadata (Chapters, Exam Level, Language, Private/Public, Free/Paid, Shuffle, MCQ Mart, PYQ Marketplace) & Question/Option Images
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS chapter_name text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS exam_level text NOT NULL DEFAULT 'Competitive Exam';
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'English';
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private';
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS is_free boolean NOT NULL DEFAULT true;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS price_paise integer NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'bank';
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS share_slug text;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS shuffle_questions boolean NOT NULL DEFAULT true;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS shuffle_options boolean NOT NULL DEFAULT true;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS allow_pyq_purchase boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mcq_studio_question_folders_slug
  ON mcq_studio_question_folders (share_slug) WHERE share_slug IS NOT NULL;

-- Phase 5: PDF Mart Direct Upload & Auto-Compression Storage Metadata
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS storage_key text;
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS original_size_bytes bigint NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS compressed_size_bytes bigint NOT NULL DEFAULT 0;
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS compression_ratio_percent integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_mcq_studio_question_folders_mart
  ON mcq_studio_question_folders (is_published, visibility, category, updated_at DESC);

ALTER TABLE mcq_studio_bank_questions
  ADD COLUMN IF NOT EXISTS question_image_url text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_bank_questions
  ADD COLUMN IF NOT EXISTS option_images_json jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE mcq_studio_bank_questions
  ADD COLUMN IF NOT EXISTS difficulty text NOT NULL DEFAULT 'Medium';
ALTER TABLE mcq_studio_bank_questions
  ADD COLUMN IF NOT EXISTS points integer NOT NULL DEFAULT 1;
ALTER TABLE mcq_studio_bank_questions
  ADD COLUMN IF NOT EXISTS negative_marks numeric(5,2) NOT NULL DEFAULT 0;

-- Phase 6: Custom Teacher Courses/Subjects, Target Question Count & Live MCQ Mart Nested Folders (B2C/B2B Folder Pricing)
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS target_question_count integer NOT NULL DEFAULT 25;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 30;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS launch_at timestamptz;
ALTER TABLE mcq_studio_question_folders
  ADD COLUMN IF NOT EXISTS test_mode text NOT NULL DEFAULT 'single';

CREATE TABLE IF NOT EXISTS mcq_studio_teacher_taxonomy (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('course', 'subject')),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, kind, name)
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_teacher_taxonomy_lookup
  ON mcq_studio_teacher_taxonomy (teacher_id, kind, created_at ASC);

CREATE TABLE IF NOT EXISTS mcq_studio_mart_folders (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  parent_folder_id text REFERENCES mcq_studio_mart_folders(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon_key text NOT NULL DEFAULT 'folder',
  logo_url text NOT NULL DEFAULT '',
  sell_b2c boolean NOT NULL DEFAULT true,
  b2c_price_paise integer NOT NULL DEFAULT 0 CHECK (b2c_price_paise >= 0),
  sell_b2b boolean NOT NULL DEFAULT false,
  b2b_price_paise integer NOT NULL DEFAULT 0 CHECK (b2b_price_paise >= 0),
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_mart_folders_teacher
  ON mcq_studio_mart_folders (teacher_id, parent_folder_id, sort_order, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_mart_folder_tests (
  id text PRIMARY KEY,
  mart_folder_id text NOT NULL REFERENCES mcq_studio_mart_folders(id) ON DELETE CASCADE,
  test_folder_id text NOT NULL REFERENCES mcq_studio_question_folders(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mart_folder_id, test_folder_id)
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_mart_folder_tests_folder
  ON mcq_studio_mart_folder_tests (mart_folder_id, sort_order, created_at ASC);

-- Student question error/typo reports (visible to teacher in Test List -> Report)
CREATE TABLE IF NOT EXISTS mcq_studio_question_reports (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  test_id text NOT NULL,
  question_id text NOT NULL DEFAULT '',
  question_number integer NOT NULL DEFAULT 1,
  reason text NOT NULL DEFAULT 'Wrong Answer Key',
  details text NOT NULL DEFAULT '',
  reporter_name text NOT NULL DEFAULT 'Student',
  reporter_user_id text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_at timestamptz,
  resolved_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_question_reports_teacher
  ON mcq_studio_question_reports (teacher_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_question_reports_test
  ON mcq_studio_question_reports (test_id, created_at DESC);

-- Multi-section support on bank questions + distribution mode & B2B share % on folders
ALTER TABLE mcq_studio_bank_questions ADD COLUMN IF NOT EXISTS section_name text NOT NULL DEFAULT 'Section A';
ALTER TABLE mcq_studio_question_folders ADD COLUMN IF NOT EXISTS distribution_mode text NOT NULL DEFAULT 'private';
ALTER TABLE mcq_studio_question_folders ADD COLUMN IF NOT EXISTS b2b_share_percent integer NOT NULL DEFAULT 40;

-- ============================================================================
-- PDF Mart V2: Digital Bookstore, Collections, Entitlements, Purchases,
-- Reading Progress, Bookmarks, Wishlist & Storefront Settings (Additive)
-- ============================================================================
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS author_name text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS exam_category text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'English';
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS tags_json jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS collection_id text;
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS cover_image_url text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS page_count integer NOT NULL DEFAULT 0 CHECK (page_count >= 0);
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS preview_page_limit integer NOT NULL DEFAULT 3 CHECK (preview_page_limit >= 0);
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS allow_download boolean NOT NULL DEFAULT false;
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS allow_print boolean NOT NULL DEFAULT false;
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public';
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS student_access text NOT NULL DEFAULT 'all';
ALTER TABLE mcq_studio_pdf_mart
  ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0);

CREATE TABLE IF NOT EXISTS mcq_studio_pdf_collections (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT 'General',
  exam_category text NOT NULL DEFAULT '',
  cover_image_url text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_pdf_collections_teacher
  ON mcq_studio_pdf_collections (teacher_id, is_deleted, sort_order, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_pdf_purchases (
  id text PRIMARY KEY,
  pdf_id text NOT NULL REFERENCES mcq_studio_pdf_mart(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  student_id text NOT NULL,
  student_email text NOT NULL DEFAULT '',
  student_name text NOT NULL DEFAULT 'Student',
  amount_paise integer NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
  platform_fee_paise integer NOT NULL DEFAULT 0 CHECK (platform_fee_paise >= 0),
  creator_share_paise integer NOT NULL DEFAULT 0 CHECK (creator_share_paise >= 0),
  gateway text NOT NULL DEFAULT 'free' CHECK (gateway IN ('free', 'razorpay', 'upi_utr')),
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_signature text,
  utr_number text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'pending_verification', 'paid', 'failed', 'rejected')),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_pdf_purchases_student
  ON mcq_studio_pdf_purchases (student_id, pdf_id, status);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_pdf_purchases_teacher
  ON mcq_studio_pdf_purchases (teacher_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_pdf_reading_progress (
  student_id text NOT NULL,
  pdf_id text NOT NULL REFERENCES mcq_studio_pdf_mart(id) ON DELETE CASCADE,
  current_page integer NOT NULL DEFAULT 1 CHECK (current_page >= 1),
  total_pages integer NOT NULL DEFAULT 0 CHECK (total_pages >= 0),
  progress_percent integer NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, pdf_id)
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_pdf_reading_progress_pdf
  ON mcq_studio_pdf_reading_progress (pdf_id, last_read_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_pdf_bookmarks (
  id text PRIMARY KEY,
  student_id text NOT NULL,
  pdf_id text NOT NULL REFERENCES mcq_studio_pdf_mart(id) ON DELETE CASCADE,
  page_number integer NOT NULL CHECK (page_number >= 1),
  label text NOT NULL DEFAULT '',
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_pdf_bookmarks_lookup
  ON mcq_studio_pdf_bookmarks (student_id, pdf_id, is_deleted, page_number ASC);

CREATE TABLE IF NOT EXISTS mcq_studio_pdf_wishlist (
  student_id text NOT NULL,
  pdf_id text NOT NULL REFERENCES mcq_studio_pdf_mart(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, pdf_id)
);

CREATE TABLE IF NOT EXISTS mcq_studio_pdf_storefront_settings (
  teacher_id text PRIMARY KEY,
  headline text NOT NULL DEFAULT '',
  subheadline text NOT NULL DEFAULT '',
  featured_pdf_id text,
  accent_color text NOT NULL DEFAULT '#7C3AED',
  show_free_shelf boolean NOT NULL DEFAULT true,
  show_popular_shelf boolean NOT NULL DEFAULT true,
  default_preview_pages integer NOT NULL DEFAULT 3 CHECK (default_preview_pages >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- Self-Hosted LMS Live Classroom (MediaMTX WHIP/WHEP/LL-HLS + YouTube Fallback)
-- Gated Batches, Enrollments, Attendance, Live Polls & Live Doubt/Chat
-- ============================================================================
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS batch_id text;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS stream_mode text NOT NULL DEFAULT 'eltnoy_live';
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS access_mode text NOT NULL DEFAULT 'batch_only';
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS stream_key_hash text;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS stream_path text;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS max_concurrent_viewers integer NOT NULL DEFAULT 60 CHECK (max_concurrent_viewers BETWEEN 1 AND 1000);
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS invite_code text;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS allow_chat boolean NOT NULL DEFAULT true;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS allow_polls boolean NOT NULL DEFAULT true;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS recording_saved_id text;

CREATE INDEX IF NOT EXISTS idx_mcq_studio_sessions_batch
  ON mcq_studio_sessions (batch_id, status, updated_at DESC)
  WHERE batch_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS mcq_studio_lms_batches (
  id text PRIMARY KEY,
  teacher_id text NOT NULL,
  teacher_name text NOT NULL DEFAULT 'Educator',
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  exam_category text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  cover_image_url text NOT NULL DEFAULT '',
  price_paise integer NOT NULL DEFAULT 0 CHECK (price_paise >= 0),
  validity_days integer NOT NULL DEFAULT 90 CHECK (validity_days BETWEEN 1 AND 1825),
  max_students integer NOT NULL DEFAULT 100 CHECK (max_students BETWEEN 1 AND 5000),
  auto_approve_free boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_lms_batches_teacher
  ON mcq_studio_lms_batches (teacher_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_lms_enrollments (
  id text PRIMARY KEY,
  batch_id text NOT NULL REFERENCES mcq_studio_lms_batches(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  student_id text NOT NULL,
  student_name text NOT NULL DEFAULT 'Student',
  student_email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  payment_mode text NOT NULL DEFAULT 'free' CHECK (payment_mode IN ('free', 'upi_utr', 'razorpay', 'teacher_added')),
  amount_paise integer NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
  utr_number text,
  expires_at timestamptz,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_lms_enrollments_batch
  ON mcq_studio_lms_enrollments (batch_id, status, enrolled_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_lms_enrollments_student
  ON mcq_studio_lms_enrollments (student_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_live_attendance (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES mcq_studio_sessions(id) ON DELETE CASCADE,
  batch_id text,
  student_id text NOT NULL,
  student_name text NOT NULL DEFAULT 'Student',
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_ping_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  watch_seconds integer NOT NULL DEFAULT 0 CHECK (watch_seconds >= 0),
  device_session_id text NOT NULL DEFAULT '',
  UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_live_attendance_session
  ON mcq_studio_live_attendance (session_id, last_ping_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_live_polls (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES mcq_studio_sessions(id) ON DELETE CASCADE,
  teacher_id text NOT NULL,
  question_id text,
  question_text text NOT NULL,
  options_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  correct_index integer CHECK (correct_index IS NULL OR (correct_index BETWEEN 0 AND 5)),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_live_polls_session
  ON mcq_studio_live_polls (session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS mcq_studio_live_poll_votes (
  poll_id text NOT NULL REFERENCES mcq_studio_live_polls(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  student_name text NOT NULL DEFAULT 'Student',
  selected_index integer NOT NULL CHECK (selected_index BETWEEN 0 AND 5),
  response_ms integer NOT NULL DEFAULT 0 CHECK (response_ms >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, student_id)
);

CREATE TABLE IF NOT EXISTS mcq_studio_live_chat (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES mcq_studio_sessions(id) ON DELETE CASCADE,
  sender_id text NOT NULL,
  sender_role text NOT NULL DEFAULT 'student' CHECK (sender_role IN ('teacher', 'student')),
  sender_name text NOT NULL DEFAULT 'Student',
  message text NOT NULL,
  is_doubt boolean NOT NULL DEFAULT false,
  is_pinned boolean NOT NULL DEFAULT false,
  is_resolved boolean NOT NULL DEFAULT false,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcq_studio_live_chat_session
  ON mcq_studio_live_chat (session_id, is_deleted, created_at DESC);

-- ============================================================================
-- Live Studio Redesign: Schedule Metadata, Conflict Windows & Cancellation
-- ============================================================================
ALTER TABLE mcq_studio_sessions
  DROP CONSTRAINT IF EXISTS mcq_studio_sessions_status_check;
ALTER TABLE mcq_studio_sessions
  ADD CONSTRAINT mcq_studio_sessions_status_check
  CHECK (status IN ('draft', 'live', 'ended', 'cancelled'));

ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS chapter text NOT NULL DEFAULT '';
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 480);
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata';
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS recurring_rule text NOT NULL DEFAULT 'none';
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS recording_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS attached_pdf_id text;
ALTER TABLE mcq_studio_sessions
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_mcq_studio_sessions_teacher_schedule
  ON mcq_studio_sessions (teacher_id, status, scheduled_at ASC NULLS LAST, updated_at DESC);





