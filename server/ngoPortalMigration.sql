-- ELTNOY NGO Portal — Phase 1 Database Migration (Additive & Idempotent)
-- Reuses existing `users`, `auth_sessions`, `institute_websites`, `website_content`,
-- `institute_wallet_entries`, and `audit_events`. No duplicate user or session tables.

-- 1. Safely extend `users.role` CHECK constraint to include the separate `volunteer` role.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.users'::regclass AND conname = 'users_role_check'
  ) THEN
    ALTER TABLE users DROP CONSTRAINT users_role_check;
  END IF;
  ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('candidate', 'center', 'official', 'volunteer'));
END $$;

-- 2. F. ngo_user_documents (created before profiles so profile_photo_document_id FK resolves cleanly)
CREATE TABLE IF NOT EXISTS ngo_user_documents (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institute_id text REFERENCES users(id) ON DELETE SET NULL,
  owner_role text NOT NULL CHECK (owner_role IN ('candidate', 'volunteer')),
  doc_type text NOT NULL CHECK (doc_type IN ('photo', 'id_proof', 'marksheet', 'bonafide', 'resume', 'other')),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 200),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  storage_key text NOT NULL UNIQUE CHECK (storage_key ~ '^[0-9a-f-]{36}$'),
  verified boolean NOT NULL DEFAULT false,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_user_documents_user_idx
  ON ngo_user_documents(user_id, owner_role, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS ngo_user_documents_institute_idx
  ON ngo_user_documents(institute_id, uploaded_at DESC);

-- 3. A. student_profiles (1:1 extension of users where role = 'candidate')
CREATE TABLE IF NOT EXISTS student_profiles (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  student_code text NOT NULL UNIQUE,
  institute_id text REFERENCES users(id) ON DELETE SET NULL,
  date_of_birth date,
  gender text NOT NULL DEFAULT '' CHECK (gender IN ('', 'Male', 'Female', 'Other')),
  father_name text NOT NULL DEFAULT '',
  mother_name text NOT NULL DEFAULT '',
  profile_photo_document_id text REFERENCES ngo_user_documents(id) ON DELETE SET NULL,
  address text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  pin_code text NOT NULL DEFAULT '',
  education_level text NOT NULL DEFAULT '',
  class_or_course text NOT NULL DEFAULT '',
  institution_name text NOT NULL DEFAULT '',
  board_or_university text NOT NULL DEFAULT '',
  academic_year text NOT NULL DEFAULT '',
  previous_qualification text NOT NULL DEFAULT '',
  academic_score text NOT NULL DEFAULT '',
  profile_completion_pct smallint NOT NULL DEFAULT 0 CHECK (profile_completion_pct BETWEEN 0 AND 100),
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_profiles_institute_idx
  ON student_profiles(institute_id, created_at DESC);
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS mobile text NOT NULL DEFAULT '';
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS alternate_mobile text NOT NULL DEFAULT '';
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS aadhaar_last4 text NOT NULL DEFAULT '';
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS aadhaar_hash text NOT NULL DEFAULT '';
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS referral_code text NOT NULL DEFAULT '';
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS signature_document_id text REFERENCES ngo_user_documents(id) ON DELETE SET NULL;

-- Safely extend `ngo_user_documents.doc_type` CHECK constraint to include `signature`.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.ngo_user_documents'::regclass AND conname = 'ngo_user_documents_doc_type_check'
  ) THEN
    ALTER TABLE ngo_user_documents DROP CONSTRAINT ngo_user_documents_doc_type_check;
  END IF;
  ALTER TABLE ngo_user_documents ADD CONSTRAINT ngo_user_documents_doc_type_check
    CHECK (doc_type IN ('photo', 'signature', 'id_proof', 'marksheet', 'bonafide', 'resume', 'other'));
END $$;

-- 4. B. volunteer_profiles (1:1 extension of users where role = 'volunteer')
CREATE TABLE IF NOT EXISTS volunteer_profiles (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  volunteer_code text NOT NULL UNIQUE,
  institute_id text REFERENCES users(id) ON DELETE SET NULL,
  date_of_birth date,
  gender text NOT NULL DEFAULT '' CHECK (gender IN ('', 'Male', 'Female', 'Other')),
  profile_photo_document_id text REFERENCES ngo_user_documents(id) ON DELETE SET NULL,
  address text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  pin_code text NOT NULL DEFAULT '',
  qualification text NOT NULL DEFAULT '',
  occupation text NOT NULL DEFAULT '',
  skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  experience text NOT NULL DEFAULT '',
  interests text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_location text NOT NULL DEFAULT '',
  availability text NOT NULL DEFAULT '',
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS volunteer_profiles_institute_idx
  ON volunteer_profiles(institute_id, verification_status, created_at DESC);

-- 5. C. ngo_memberships
CREATE TABLE IF NOT EXISTS ngo_memberships (
  id text PRIMARY KEY,
  membership_code text NOT NULL UNIQUE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('general', 'student', 'professional', 'institutional')),
  applicant_name text NOT NULL CHECK (char_length(btrim(applicant_name)) BETWEEN 2 AND 160),
  mobile text NOT NULL CHECK (char_length(btrim(mobile)) BETWEEN 7 AND 25),
  email text NOT NULL CHECK (char_length(btrim(email)) BETWEEN 5 AND 254),
  application_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'approved', 'rejected')),
  reviewed_by text REFERENCES users(id) ON DELETE SET NULL,
  fee_paise bigint NOT NULL DEFAULT 0 CHECK (fee_paise >= 0),
  utr_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_memberships_institute_idx
  ON ngo_memberships(institute_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ngo_memberships_user_idx
  ON ngo_memberships(user_id, created_at DESC);

-- 6. D. ngo_program_applications (scholarship, free_education, job)
CREATE TABLE IF NOT EXISTS ngo_program_applications (
  id text PRIMARY KEY,
  application_code text NOT NULL UNIQUE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_type text NOT NULL CHECK (program_type IN ('scholarship', 'free_education', 'job')),
  sub_category text NOT NULL DEFAULT '',
  form_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected')),
  review_notes text NOT NULL DEFAULT '',
  reviewed_by text REFERENCES users(id) ON DELETE SET NULL,
  fee_paise bigint NOT NULL DEFAULT 0 CHECK (fee_paise >= 0),
  utr_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_program_applications_institute_idx
  ON ngo_program_applications(institute_id, program_type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ngo_program_applications_user_idx
  ON ngo_program_applications(user_id, created_at DESC);
ALTER TABLE ngo_program_applications ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE ngo_program_applications ADD COLUMN IF NOT EXISTS applicant_name text NOT NULL DEFAULT '';
ALTER TABLE ngo_program_applications ADD COLUMN IF NOT EXISTS applicant_email text NOT NULL DEFAULT '';
ALTER TABLE ngo_program_applications ADD COLUMN IF NOT EXISTS applicant_mobile text NOT NULL DEFAULT '';

-- 7. E. ngo_contact_enquiries
CREATE TABLE IF NOT EXISTS ngo_contact_enquiries (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  mobile text NOT NULL CHECK (char_length(btrim(mobile)) BETWEEN 7 AND 25),
  email text NOT NULL CHECK (char_length(btrim(email)) BETWEEN 5 AND 254),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 2 AND 160),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 5 AND 2000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
  admin_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_contact_enquiries_institute_idx
  ON ngo_contact_enquiries(institute_id, status, created_at DESC);

-- 8. G. ngo_volunteer_assignments
CREATE TABLE IF NOT EXISTS ngo_volunteer_assignments (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  volunteer_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_title text NOT NULL CHECK (char_length(btrim(project_title)) BETWEEN 2 AND 200),
  role_title text NOT NULL DEFAULT 'Volunteer',
  location text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'active', 'completed', 'cancelled')),
  hours_logged integer NOT NULL DEFAULT 0 CHECK (hours_logged >= 0),
  activity_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_volunteer_assignments_volunteer_idx
  ON ngo_volunteer_assignments(volunteer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ngo_volunteer_assignments_institute_idx
  ON ngo_volunteer_assignments(institute_id, status, created_at DESC);

-- 9. H. ngo_certificates
CREATE TABLE IF NOT EXISTS ngo_certificates (
  id text PRIMARY KEY,
  certificate_code text NOT NULL UNIQUE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_role text NOT NULL CHECK (recipient_role IN ('candidate', 'volunteer', 'member')),
  certificate_type text NOT NULL CHECK (certificate_type IN ('membership', 'scholarship', 'free_education', 'volunteer', 'appreciation')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_by text REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ngo_certificates_user_idx
  ON ngo_certificates(user_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS ngo_certificates_institute_idx
  ON ngo_certificates(institute_id, issued_at DESC);

-- 10. I. ngo_notifications
CREATE TABLE IF NOT EXISTS ngo_notifications (
  id text PRIMARY KEY,
  institute_id text REFERENCES users(id) ON DELETE SET NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 2 AND 2000),
  category text NOT NULL DEFAULT 'general',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_notifications_user_idx
  ON ngo_notifications(user_id, is_read, created_at DESC);

-- 11. J. ngo_donations (Verification-gated donations: wallet is credited ONLY after Super Admin verification)
CREATE TABLE IF NOT EXISTS ngo_donations (
  id text PRIMARY KEY,
  donation_code text NOT NULL UNIQUE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  donor_name text NOT NULL CHECK (char_length(btrim(donor_name)) BETWEEN 2 AND 160),
  donor_mobile text NOT NULL DEFAULT '',
  donor_email text NOT NULL DEFAULT '',
  purpose text NOT NULL DEFAULT 'General Donation',
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  utr_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'verified', 'rejected')),
  wallet_entry_id text UNIQUE REFERENCES institute_wallet_entries(id) ON DELETE SET NULL,
  verified_by text REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  review_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_donations_institute_idx
  ON ngo_donations(institute_id, status, created_at DESC);

-- 12. K. ngo_scholarship_email_otps (6-digit Email OTP challenges for NGO Scholarship OTR registration)
CREATE TABLE IF NOT EXISTS ngo_scholarship_email_otps (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  otp_hash text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_scholarship_email_otps_email_idx
  ON ngo_scholarship_email_otps(lower(email), created_at DESC);

-- 13. L. eltnoy_platform_wallet_entries (Super Admin ELTNOY Wallet — 7% commission + ₹100 exam conduct fee ledger)
CREATE TABLE IF NOT EXISTS eltnoy_platform_wallet_entries (
  id text PRIMARY KEY,
  institute_id text REFERENCES users(id) ON DELETE SET NULL,
  source_type text NOT NULL CHECK (source_type IN ('ngo_scholarship_form', 'exam_form', 'manual_adjustment')),
  application_id text,
  application_code text NOT NULL DEFAULT '',
  exam_or_scheme text NOT NULL DEFAULT '',
  candidate_name text NOT NULL DEFAULT '',
  gross_fee_paise bigint NOT NULL CHECK (gross_fee_paise >= 0),
  commission_bps integer NOT NULL DEFAULT 700 CHECK (commission_bps BETWEEN 0 AND 10000),
  commission_paise bigint NOT NULL CHECK (commission_paise >= 0),
  exam_conduct_fee_paise bigint NOT NULL DEFAULT 0 CHECK (exam_conduct_fee_paise >= 0),
  total_eltnoy_credit_paise bigint NOT NULL CHECK (total_eltnoy_credit_paise >= 0),
  client_net_paise bigint NOT NULL CHECK (client_net_paise >= 0),
  payment_reference text UNIQUE,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eltnoy_platform_wallet_entries_created_idx
  ON eltnoy_platform_wallet_entries(created_at DESC);
CREATE INDEX IF NOT EXISTS eltnoy_platform_wallet_entries_institute_idx
  ON eltnoy_platform_wallet_entries(institute_id, created_at DESC);

-- 14. M. Extend ngo_donations for Razorpay payment gateway + cryptographic verification
ALTER TABLE ngo_donations ADD COLUMN IF NOT EXISTS payment_gateway text NOT NULL DEFAULT 'upi_qr';
ALTER TABLE ngo_donations ADD COLUMN IF NOT EXISTS razorpay_order_id text;
ALTER TABLE ngo_donations ADD COLUMN IF NOT EXISTS razorpay_payment_id text;
ALTER TABLE ngo_donations ADD COLUMN IF NOT EXISTS razorpay_signature text;
CREATE UNIQUE INDEX IF NOT EXISTS ngo_donations_razorpay_order_idx
  ON ngo_donations(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ngo_donations_razorpay_payment_idx
  ON ngo_donations(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;

-- 15. N. ngo_team_members (Dynamic Leadership & Team Carousel for GROW INDIA & NGO websites)
CREATE TABLE IF NOT EXISTS ngo_team_members (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  designation text NOT NULL CHECK (char_length(btrim(designation)) BETWEEN 2 AND 100),
  photo_url text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_team_members_institute_idx
  ON ngo_team_members(institute_id, is_active, display_order ASC, created_at ASC);

-- 16. O. ngo_success_stories (Dynamic Success Stories CMS for NGO homepage & stories section)
CREATE TABLE IF NOT EXISTS ngo_success_stories (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
  summary text NOT NULL DEFAULT '',
  student_name text NOT NULL DEFAULT '',
  image_url text NOT NULL DEFAULT '',
  video_url text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_success_stories_institute_idx
  ON ngo_success_stories(institute_id, is_published, display_order ASC, published_at DESC);

-- 17. P. ngo_latest_updates (Dynamic Latest Updates / Notices / Job Vacancies / Scholarship Announcements)
CREATE TABLE IF NOT EXISTS ngo_latest_updates (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 240),
  category text NOT NULL DEFAULT 'announcement' CHECK (category IN ('announcement', 'scholarship', 'job', 'event')),
  summary text NOT NULL DEFAULT '',
  badge_text text NOT NULL DEFAULT '',
  link_url text NOT NULL DEFAULT '',
  published_date date NOT NULL DEFAULT CURRENT_DATE,
  is_published boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_latest_updates_institute_idx
  ON ngo_latest_updates(institute_id, is_published, published_date DESC, created_at DESC);

-- 18. Q. ngo_staff_members (Dedicated NGO Staff accounts managed by Institute Admin & Super Admin)
CREATE TABLE IF NOT EXISTS ngo_staff_members (
  id text PRIMARY KEY,
  staff_code text NOT NULL UNIQUE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  email text NOT NULL CHECK (char_length(btrim(email)) BETWEEN 5 AND 254),
  mobile text NOT NULL DEFAULT '',
  designation text NOT NULL DEFAULT 'Field Coordinator',
  department text NOT NULL DEFAULT 'Operations',
  location text NOT NULL DEFAULT '',
  role_label text NOT NULL DEFAULT 'staff' CHECK (role_label IN ('staff', 'coordinator', 'manager', 'accountant')),
  password_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended')),
  status_reason text NOT NULL DEFAULT '',
  last_login_at timestamptz,
  login_count integer NOT NULL DEFAULT 0 CHECK (login_count >= 0),
  approved_by text REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_staff_members_institute_idx
  ON ngo_staff_members(institute_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ngo_staff_members_email_idx
  ON ngo_staff_members(lower(email));

-- 19. R. ngo_staff_sessions (Dedicated httpOnly cookie sessions for NGO Staff Portal)
CREATE TABLE IF NOT EXISTS ngo_staff_sessions (
  token_hash text PRIMARY KEY,
  staff_id text NOT NULL REFERENCES ngo_staff_members(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_staff_sessions_staff_idx
  ON ngo_staff_sessions(staff_id, expires_at DESC);

-- 20. S. ngo_staff_reports (Daily field & office activity reports submitted by NGO Staff, visible to Institute & Super Admin)
CREATE TABLE IF NOT EXISTS ngo_staff_reports (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  staff_id text NOT NULL REFERENCES ngo_staff_members(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
  category text NOT NULL DEFAULT 'field_visit' CHECK (category IN ('field_visit', 'office_work', 'event', 'outreach', 'support')),
  summary text NOT NULL CHECK (char_length(btrim(summary)) BETWEEN 5 AND 2000),
  location text NOT NULL DEFAULT '',
  beneficiaries_count integer NOT NULL DEFAULT 0 CHECK (beneficiaries_count >= 0),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed')),
  review_notes text NOT NULL DEFAULT '',
  reviewed_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_staff_reports_institute_idx
  ON ngo_staff_reports(institute_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ngo_staff_reports_staff_idx
  ON ngo_staff_reports(staff_id, created_at DESC);

-- 21. NGO Subscription Packages (Monthly ₹1,500 + ₹5,000 one-time setup, 1 Yr ₹10,000, 3 Yr ₹25,000, 10 Yr ₹50,000, One-Time Setup ₹1,00,000; Domain self-purchased by NGO)
ALTER TABLE subscription_packages ADD COLUMN IF NOT EXISTS validity_months integer;
ALTER TABLE subscription_packages ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'institute';
ALTER TABLE subscription_packages ADD COLUMN IF NOT EXISTS setup_fee_paise bigint NOT NULL DEFAULT 0;

INSERT INTO subscription_packages (
  id, code, name, validity_years, validity_months, base_fee_paise, setup_fee_paise, badge_text, benefit_highlight,
  future_service_discount_percent, is_highlighted, is_active, display_order, audience
)
VALUES
  ('pkg-ngo-monthly', 'ngo_monthly', 'Monthly NGO Plan', 1, 1, 150000, 500000, 'Monthly', '₹1,500 / month + ₹5,000 one-time setup · Domain self-purchased by NGO', 0, FALSE, TRUE, 10, 'ngo'),
  ('pkg-ngo-1y', 'ngo_1_year', '1 Year NGO Plan', 1, NULL, 1000000, 0, NULL, '₹10,000 / year · Complete NGO Portal · Domain self-purchased by NGO', 0, FALSE, TRUE, 11, 'ngo'),
  ('pkg-ngo-3y', 'ngo_3_year', '3 Year NGO Plan', 3, NULL, 2500000, 0, 'Popular', '₹25,000 for 3 years · Save ₹5,000 · Domain self-purchased by NGO', 10, TRUE, TRUE, 12, 'ngo'),
  ('pkg-ngo-10y', 'ngo_10_year', '10 Year NGO Plan', 10, NULL, 5000000, 0, 'Long Term', '₹50,000 for 10 years · Best long-term value · Domain self-purchased by NGO', 25, FALSE, TRUE, 13, 'ngo'),
  ('pkg-ngo-onetime', 'ngo_one_time', 'One-Time Setup (Lifetime)', 99, NULL, 10000000, 0, 'One-Time Setup', '₹1,00,000 One-Time Setup · Zero annual renewal · Domain self-purchased by NGO', 50, FALSE, TRUE, 14, 'ngo')
ON CONFLICT (id) DO UPDATE SET
  base_fee_paise = EXCLUDED.base_fee_paise,
  setup_fee_paise = EXCLUDED.setup_fee_paise,
  benefit_highlight = EXCLUDED.benefit_highlight,
  validity_months = EXCLUDED.validity_months,
  audience = EXCLUDED.audience,
  updated_at = NOW();

-- 22. Marketing Management: Public Visitor / Free Demo Enquiry Register
CREATE TABLE IF NOT EXISTS marketing_enquiries (
  id uuid PRIMARY KEY,
  enquiry_code text NOT NULL UNIQUE,
  visitor_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL DEFAULT '',
  organization_type text NOT NULL,
  plan_interest text NOT NULL,
  start_timeline text[] NOT NULL DEFAULT ARRAY[]::text[],
  address text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  pin_code text NOT NULL DEFAULT '',
  latitude double precision,
  longitude double precision,
  demo_date date,
  demo_time text NOT NULL DEFAULT '',
  is_free_demo boolean NOT NULL DEFAULT TRUE,
  source text NOT NULL DEFAULT 'whatsapp_link',
  visitor_notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'demo_scheduled', 'follow_up', 'converted', 'lost')),
  follow_up_date date,
  next_follow_up_date date,
  reminder_note text NOT NULL DEFAULT '',
  report_notes text NOT NULL DEFAULT '',
  updated_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketing_enquiries_created_idx
  ON marketing_enquiries(created_at DESC);
CREATE INDEX IF NOT EXISTS marketing_enquiries_followup_idx
  ON marketing_enquiries(next_follow_up_date, status);

-- 23. NGO Membership 5-Category Validity, Certificate & Member ID Card Columns
DO $$
DECLARE
  constraint_rec record;
BEGIN
  FOR constraint_rec IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'ngo_memberships'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%category%'
  LOOP
    EXECUTE format('ALTER TABLE ngo_memberships DROP CONSTRAINT IF EXISTS %I', constraint_rec.conname);
  END LOOP;
END $$;

ALTER TABLE ngo_memberships
  ADD CONSTRAINT ngo_memberships_category_check
  CHECK (category IN ('basic', 'general', 'active', 'silver', 'gold', 'platinum', 'lifetime', 'student', 'professional', 'institutional'));

ALTER TABLE ngo_memberships
  ADD COLUMN IF NOT EXISTS issued_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_lifetime boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS validity_label text,
  ADD COLUMN IF NOT EXISTS date_of_birth text,
  ADD COLUMN IF NOT EXISTS photo_data_url text,
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz,
  ADD COLUMN IF NOT EXISTS login_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS renewal_reminder_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS renewal_reminder_for_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS renewal_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_renewed_at timestamptz;

CREATE INDEX IF NOT EXISTS ngo_memberships_institute_code_idx
  ON ngo_memberships(institute_id, lower(membership_code));

CREATE TABLE IF NOT EXISTS ngo_member_sessions (
  token_hash text PRIMARY KEY,
  member_id text NOT NULL REFERENCES ngo_memberships(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_member_sessions_member_idx
  ON ngo_member_sessions(member_id, expires_at DESC);

-- 24. NGO Live Meet Sessions & Attendance (Strictly Institute-Created & Host-Activated)
CREATE TABLE IF NOT EXISTS ngo_live_meetings (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_code text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
  description text NOT NULL DEFAULT '',
  host_name text NOT NULL DEFAULT '',
  allowed_roles text[] NOT NULL DEFAULT ARRAY['member', 'volunteer', 'employee', 'trainee', 'interviewer', 'candidate']::text[],
  passcode text NOT NULL DEFAULT '',
  require_verified_id boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended', 'cancelled')),
  scheduled_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_live_meetings_institute_idx
  ON ngo_live_meetings(institute_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ngo_live_meetings_code_idx
  ON ngo_live_meetings(lower(room_code));

CREATE TABLE IF NOT EXISTS ngo_live_meeting_attendees (
  id text PRIMARY KEY,
  meeting_id text NOT NULL REFERENCES ngo_live_meetings(id) ON DELETE CASCADE,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  participant_name text NOT NULL CHECK (char_length(btrim(participant_name)) BETWEEN 2 AND 160),
  participant_id text NOT NULL CHECK (char_length(btrim(participant_id)) BETWEEN 2 AND 80),
  role text NOT NULL CHECK (role IN ('member', 'volunteer', 'employee', 'trainee', 'interviewer', 'candidate')),
  is_verified boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz
);
CREATE INDEX IF NOT EXISTS ngo_live_meeting_attendees_meeting_idx
  ON ngo_live_meeting_attendees(meeting_id, joined_at DESC);

-- 25. NGO 80G Donation Metadata & Live Crowdfunding Campaigns Engine
ALTER TABLE ngo_donations
  ADD COLUMN IF NOT EXISTS donor_pan text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS donor_address text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS donor_type text NOT NULL DEFAULT 'Individual',
  ADD COLUMN IF NOT EXISTS want_80g boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS campaign_id text;

CREATE TABLE IF NOT EXISTS ngo_crowdfunding_campaigns (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_code text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
  pillar text NOT NULL DEFAULT 'Education Support'
    CHECK (pillar IN ('Education Support', 'Health & Nutrition', 'Women Empowerment', 'Livelihood & Skills', 'Community Development')),
  summary text NOT NULL DEFAULT '',
  story text NOT NULL DEFAULT '',
  image_url text NOT NULL DEFAULT '',
  goal_paise bigint NOT NULL CHECK (goal_paise > 0),
  raised_paise bigint NOT NULL DEFAULT 0 CHECK (raised_paise >= 0),
  supporters_count integer NOT NULL DEFAULT 0 CHECK (supporters_count >= 0),
  suggested_amount_inr integer NOT NULL DEFAULT 1000 CHECK (suggested_amount_inr >= 10),
  beneficiary_info text NOT NULL DEFAULT '',
  end_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'archived')),
  is_featured boolean NOT NULL DEFAULT false,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_crowdfunding_campaigns_institute_idx
  ON ngo_crowdfunding_campaigns(institute_id, status, is_featured DESC, created_at DESC);

-- ============================================================================
-- Dedicated NGO ERP (ET-002): Beneficiaries, Relief Drives, Grants, Finance
-- ============================================================================

CREATE TABLE IF NOT EXISTS ngo_beneficiaries (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  beneficiary_code text NOT NULL,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  category text NOT NULL DEFAULT 'Education'
    CHECK (category IN ('Education', 'Health & Medical', 'Food & Ration', 'Women Empowerment', 'Child Welfare', 'Senior Citizen', 'Disaster Relief', 'Livelihood')),
  phone text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT '',
  age integer CHECK (age IS NULL OR (age >= 0 AND age <= 120)),
  village_or_city text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  aadhaar_last4 text NOT NULL DEFAULT '',
  family_size integer NOT NULL DEFAULT 1 CHECK (family_size >= 1 AND family_size <= 50),
  support_status text NOT NULL DEFAULT 'active'
    CHECK (support_status IN ('active', 'assisted', 'completed', 'archived')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, beneficiary_code)
);
CREATE INDEX IF NOT EXISTS ngo_beneficiaries_institute_idx
  ON ngo_beneficiaries(institute_id, category, support_status, created_at DESC);

CREATE TABLE IF NOT EXISTS ngo_relief_drives (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  drive_code text NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 200),
  drive_type text NOT NULL DEFAULT 'Health Camp'
    CHECK (drive_type IN ('Health Camp', 'Blood Donation Camp', 'Food & Ration', 'Sanitary Pad Drive', 'Emergency Relief', 'Organ Donor Drive', 'Education Kit', 'Tree Plantation', 'Other')),
  drive_date date NOT NULL DEFAULT CURRENT_DATE,
  location text NOT NULL DEFAULT '',
  lead_coordinator text NOT NULL DEFAULT '',
  volunteers_count integer NOT NULL DEFAULT 0 CHECK (volunteers_count >= 0),
  beneficiaries_served integer NOT NULL DEFAULT 0 CHECK (beneficiaries_served >= 0),
  units_distributed integer NOT NULL DEFAULT 0 CHECK (units_distributed >= 0),
  unit_label text NOT NULL DEFAULT 'kits',
  budget_paise bigint NOT NULL DEFAULT 0 CHECK (budget_paise >= 0),
  spent_paise bigint NOT NULL DEFAULT 0 CHECK (spent_paise >= 0),
  status text NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'ongoing', 'completed', 'cancelled')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, drive_code)
);
CREATE INDEX IF NOT EXISTS ngo_relief_drives_institute_idx
  ON ngo_relief_drives(institute_id, drive_type, status, drive_date DESC);

CREATE TABLE IF NOT EXISTS ngo_grants (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  grant_code text NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 200),
  funder_name text NOT NULL CHECK (char_length(btrim(funder_name)) BETWEEN 2 AND 160),
  funder_type text NOT NULL DEFAULT 'Corporate CSR'
    CHECK (funder_type IN ('Corporate CSR', 'Government Grant', 'Foundation', 'International', 'Institutional')),
  sanctioned_paise bigint NOT NULL DEFAULT 0 CHECK (sanctioned_paise >= 0),
  received_paise bigint NOT NULL DEFAULT 0 CHECK (received_paise >= 0),
  utilized_paise bigint NOT NULL DEFAULT 0 CHECK (utilized_paise >= 0),
  start_date date,
  end_date date,
  uc_status text NOT NULL DEFAULT 'pending'
    CHECK (uc_status IN ('pending', 'submitted', 'audited', 'approved')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('pipeline', 'active', 'completed', 'closed')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, grant_code)
);
CREATE INDEX IF NOT EXISTS ngo_grants_institute_idx
  ON ngo_grants(institute_id, status, uc_status, created_at DESC);

CREATE TABLE IF NOT EXISTS ngo_finance_entries (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  entry_type text NOT NULL CHECK (entry_type IN ('income', 'expense')),
  category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 120),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 240),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  payment_mode text NOT NULL DEFAULT 'UPI'
    CHECK (payment_mode IN ('UPI', 'Bank Transfer', 'Cash', 'CSR Grant')),
  reference_no text NOT NULL DEFAULT '',
  grant_id text,
  drive_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ngo_finance_entries_institute_idx
  ON ngo_finance_entries(institute_id, entry_date DESC, entry_type);




