-- BalaTalent.ai Career Intelligence Phase 03: Onboarding, Private Resume Vault, Skills & AI Career Roles.
-- ADR-002: Youth-safety compatible; school-age candidates never forced into adult recruitment.
-- ADR-003: Additive, idempotent, re-runnable, zero sequences, zero DELETE grants, soft-archive via removed_at.

CREATE TABLE IF NOT EXISTS balatalent_candidate_onboarding (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  full_name text NOT NULL DEFAULT '' CHECK (char_length(full_name) <= 120),
  current_city text NOT NULL DEFAULT '' CHECK (char_length(current_city) <= 120),
  candidate_category text NOT NULL DEFAULT 'college_student'
    CHECK (candidate_category IN (
      'school_student',
      'college_student',
      'fresher',
      'experienced_professional',
      'career_switcher',
      'returning_professional'
    )),
  education_level text NOT NULL DEFAULT '' CHECK (char_length(education_level) <= 80),
  degree_or_qualification text NOT NULL DEFAULT '' CHECK (char_length(degree_or_qualification) <= 160),
  college_or_university text NOT NULL DEFAULT '' CHECK (char_length(college_or_university) <= 200),
  specialization text NOT NULL DEFAULT '' CHECK (char_length(specialization) <= 160),
  graduation_year integer CHECK (graduation_year IS NULL OR graduation_year BETWEEN 1970 AND 2045),
  employment_status text NOT NULL DEFAULT '' CHECK (char_length(employment_status) <= 80),
  experience_level text NOT NULL DEFAULT 'entry'
    CHECK (experience_level IN ('student', 'entry', 'junior', 'mid', 'senior', 'lead')),
  preferred_career_domain text NOT NULL DEFAULT '' CHECK (char_length(preferred_career_domain) <= 120),
  languages text[] NOT NULL DEFAULT ARRAY[]::text[],
  career_objectives text NOT NULL DEFAULT '' CHECK (char_length(career_objectives) <= 1500),
  opportunity_types text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_industries text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_job_roles text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_locations text[] NOT NULL DEFAULT ARRAY[]::text[],
  work_modes text[] NOT NULL DEFAULT ARRAY[]::text[],
  expected_salary_min integer CHECK (expected_salary_min IS NULL OR expected_salary_min >= 0),
  expected_salary_max integer CHECK (expected_salary_max IS NULL OR expected_salary_max >= 0),
  expected_stipend_min integer CHECK (expected_stipend_min IS NULL OR expected_stipend_min >= 0),
  expected_stipend_max integer CHECK (expected_stipend_max IS NULL OR expected_stipend_max >= 0),
  salary_currency text NOT NULL DEFAULT 'INR' CHECK (char_length(salary_currency) BETWEEN 3 AND 8),
  availability text NOT NULL DEFAULT 'immediate' CHECK (char_length(availability) <= 80),
  preferred_internship_duration text NOT NULL DEFAULT '' CHECK (char_length(preferred_internship_duration) <= 80),
  willing_to_relocate boolean NOT NULL DEFAULT false,
  work_schedule text NOT NULL DEFAULT 'full_time'
    CHECK (work_schedule IN ('full_time', 'flexible', 'part_time')),
  current_step integer NOT NULL DEFAULT 1 CHECK (current_step BETWEEN 1 AND 6),
  completed_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_candidate_onboarding_completed_idx
  ON balatalent_candidate_onboarding(completed_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_resume_files (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  version_number integer NOT NULL CHECK (version_number >= 1),
  storage_key text NOT NULL UNIQUE CHECK (char_length(storage_key) BETWEEN 16 AND 128),
  original_filename text NOT NULL CHECK (char_length(btrim(original_filename)) BETWEEN 1 AND 200),
  detected_media_type text NOT NULL
    CHECK (detected_media_type IN (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )),
  file_size_bytes integer NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 5242880),
  content_sha256 text NOT NULL CHECK (char_length(content_sha256) = 64),
  is_active boolean NOT NULL DEFAULT true,
  parse_status text NOT NULL DEFAULT 'pending'
    CHECK (parse_status IN ('pending', 'processing', 'succeeded', 'failed', 'skipped')),
  extracted_json jsonb,
  parse_error text,
  parsed_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, version_number)
);

CREATE INDEX IF NOT EXISTS balatalent_resume_files_user_idx
  ON balatalent_resume_files(user_id, version_number DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_candidate_skills (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  skill_id text REFERENCES balatalent_skills(id) ON DELETE SET NULL,
  skill_name text NOT NULL CHECK (char_length(btrim(skill_name)) BETWEEN 1 AND 100),
  normalized_name text NOT NULL CHECK (char_length(btrim(normalized_name)) BETWEEN 1 AND 100),
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN (
      'programming_development',
      'artificial_intelligence',
      'data_science',
      'cybersecurity',
      'cloud_computing',
      'design_ui_ux',
      'digital_marketing',
      'sales',
      'human_resources',
      'finance',
      'accounting',
      'teaching',
      'engineering',
      'operations',
      'communication',
      'management',
      'other'
    )),
  source_kind text NOT NULL DEFAULT 'explicit'
    CHECK (source_kind IN ('explicit', 'ai_inferred', 'candidate_confirmed', 'assessment_verified')),
  proficiency text NOT NULL DEFAULT 'beginner'
    CHECK (proficiency IN ('beginner', 'intermediate', 'advanced', 'expert')),
  years_experience numeric(4, 1) NOT NULL DEFAULT 0 CHECK (years_experience >= 0 AND years_experience <= 60),
  verification_id text REFERENCES balatalent_skill_verifications(id) ON DELETE SET NULL,
  resume_file_id text REFERENCES balatalent_resume_files(id) ON DELETE SET NULL,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_kind <> 'assessment_verified' OR verification_id IS NOT NULL),
  UNIQUE (user_id, normalized_name)
);

CREATE INDEX IF NOT EXISTS balatalent_candidate_skills_user_idx
  ON balatalent_candidate_skills(user_id, source_kind, updated_at DESC)
  WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS balatalent_career_role_recommendations (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  institution_id text REFERENCES users(id) ON DELETE RESTRICT,
  role_title text NOT NULL CHECK (char_length(btrim(role_title)) BETWEEN 2 AND 140),
  rationale text NOT NULL DEFAULT '' CHECK (char_length(rationale) <= 1000),
  matched_skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  missing_skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  confidence_score integer NOT NULL DEFAULT 0 CHECK (confidence_score BETWEEN 0 AND 100),
  candidate_decision text NOT NULL DEFAULT 'pending'
    CHECK (candidate_decision IN ('pending', 'approved', 'rejected', 'modified')),
  custom_title text CHECK (custom_title IS NULL OR char_length(custom_title) <= 140),
  model_name text NOT NULL DEFAULT '' CHECK (char_length(model_name) <= 80),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS balatalent_career_role_recs_user_idx
  ON balatalent_career_role_recommendations(user_id, candidate_decision, confidence_score DESC)
  WHERE removed_at IS NULL;
