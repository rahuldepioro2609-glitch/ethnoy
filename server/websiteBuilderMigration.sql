-- Multi-Organization Website Builder, Registration Wizard & Automated Website Publishing System.
-- Additive, idempotent migration (safe to re-run inside runMigrations()).
-- Note: Uses lowercase SQL column types to match server/databaseGrants.test.ts schema parser.

-- 1. Organization Types (ET-001 .. ET-008) with concurrency-safe sequence counter for auto Institute IDs.
CREATE TABLE IF NOT EXISTS organization_types (
  code text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  id_prefix text NOT NULL UNIQUE,
  id_digits integer NOT NULL,
  description text NOT NULL DEFAULT '',
  default_sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  next_sequence bigint NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO organization_types (code, slug, name, id_prefix, id_digits, description, default_sections)
VALUES
  ('ET-001', 'school', 'School', 'EL-001-S', 9, 'Primary, secondary and senior secondary schools', '["Home","About School","Academics","Admissions","Examinations","Results","Notices","Gallery","Contact"]'::jsonb),
  ('ET-002', 'ngo', 'NGO', 'EL-001-NGO', 6, 'Non-profit organizations, trusts and foundations', '["Home","About Us","Our Mission","Projects","Campaigns","Donations","Gallery","Reports","Contact"]'::jsonb),
  ('ET-003', 'hospital', 'Hospital', 'EL-001-HOS', 6, 'Hospitals, clinics and healthcare institutions', '["Home","About Hospital","Departments","Doctors","Services","Facilities","Appointments","Health Notices","Contact"]'::jsonb),
  ('ET-004', 'college', 'College', 'EL-001-COL', 6, 'Colleges and higher education institutions', '["Home","About College","Departments","Courses","Admissions","Faculty","Examinations","Results","Placements","Contact"]'::jsonb),
  ('ET-005', 'academy', 'Academy', 'EL-001-ACA', 6, 'Coaching academies and training centers', '["Home","About Academy","Courses","Batches","Faculty","Results","Admissions","Gallery","Contact"]'::jsonb),
  ('ET-006', 'industry', 'Industry', 'EL-001-IND', 6, 'Manufacturing and corporate enterprises', '["Home","About Company","Products","Services","Manufacturing","Certifications","Careers","Contact"]'::jsonb),
  ('ET-007', 'government', 'Government Sector', 'EL-001-GOV', 6, 'Government departments and public agencies', '["Home","Department Profile","Schemes","Citizen Services","Notices","Circulars","Documents","Contact"]'::jsonb),
  ('ET-008', 'psu', 'PSUs', 'EL-001-PSU', 6, 'Public Sector Undertakings', '["Home","About PSU","Operations","Projects","Tenders","Careers","Notices","Reports","Contact"]'::jsonb)
ON CONFLICT (code) DO NOTHING;

-- 2. Immutable auto-generated Institute Identifiers (never reused, cannot be modified by institute).
CREATE TABLE IF NOT EXISTS institute_identifiers (
  institute_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  institute_code text NOT NULL UNIQUE,
  organization_type_code text NOT NULL REFERENCES organization_types(code),
  sequence_number bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_institute_identifiers_org_type
  ON institute_identifiers (organization_type_code);

-- 3. Five Professional Website Template Families.
CREATE TABLE IF NOT EXISTS website_templates (
  key text PRIMARY KEY,
  design_number integer NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO website_templates (key, design_number, name, description)
VALUES
  ('premium_modern', 1, 'Premium Modern', 'Large hero banner, modern cards, statistics and premium footer.'),
  ('corporate_professional', 2, 'Corporate Professional', 'Clean corporate layout, leadership section, services and corporate palette.'),
  ('education_hub', 3, 'Education / Institution Hub', 'Dynamic programs, examination notices, admissions, results and announcements.'),
  ('creative_visual', 4, 'Creative Visual', 'Large photography, gallery, testimonials and highlighted visual sections.'),
  ('minimal_premium', 5, 'Minimal Premium', 'Minimal editorial design, clean typography, fast responsive layout.')
ON CONFLICT (key) DO NOTHING;

-- 4. Extend existing institute_websites (1 institute = 1 primary website enforced by PRIMARY KEY institute_id).
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS organization_type_code text REFERENCES organization_types(code);
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS template_family text NOT NULL DEFAULT 'premium_modern' REFERENCES website_templates(key);
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS publish_status text NOT NULL DEFAULT 'draft';
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS completion_percent integer NOT NULL DEFAULT 0;
ALTER TABLE institute_websites ADD COLUMN IF NOT EXISTS live_version integer NOT NULL DEFAULT 0;

-- Allow all 8 organization slugs + legacy 'institute' in site_template check constraint.
ALTER TABLE institute_websites DROP CONSTRAINT IF EXISTS institute_websites_site_template_check;
ALTER TABLE institute_websites ADD CONSTRAINT institute_websites_site_template_check
  CHECK (site_template IN ('institute', 'school', 'ngo', 'hospital', 'college', 'academy', 'industry', 'government', 'psu'));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'institute_websites_publish_status_check') THEN
    ALTER TABLE institute_websites ADD CONSTRAINT institute_websites_publish_status_check
      CHECK (publish_status IN ('draft', 'incomplete', 'ready_for_submission', 'pending_approval', 'under_review', 'changes_requested', 'approved', 'published', 'suspended'));
  END IF;
END $$;

-- 5. Website CMS Content (separate draft_json vs published_json so edits never corrupt live site).
CREATE TABLE IF NOT EXISTS website_content (
  institute_id text PRIMARY KEY REFERENCES institute_websites(institute_id) ON DELETE CASCADE,
  draft_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  published_json jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Primary Website Domain Mapping (1 institute = 1 primary domain; global unique username & domain).
CREATE TABLE IF NOT EXISTS website_domains (
  id text PRIMARY KEY,
  institute_id text NOT NULL UNIQUE REFERENCES institute_websites(institute_id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE,
  primary_domain text NOT NULL UNIQUE,
  custom_domain text UNIQUE,
  domain_status text NOT NULL DEFAULT 'reserved' CHECK (domain_status IN ('reserved', 'active', 'expired', 'suspended')),
  valid_until timestamptz,
  annual_renewal_fee_paise bigint NOT NULL DEFAULT 90000,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Website Publishing Requests (multiple historical requests allowed; at most ONE active open request per institute).
CREATE TABLE IF NOT EXISTS website_publish_requests (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES institute_websites(institute_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'under_review', 'changes_requested', 'approved', 'published', 'rejected')),
  completion_percent integer NOT NULL DEFAULT 0,
  missing_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  reviewer_id text REFERENCES users(id) ON DELETE SET NULL,
  review_note text NOT NULL DEFAULT '',
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_website_publish_requests_one_open
  ON website_publish_requests (institute_id)
  WHERE status IN ('pending_approval', 'under_review');

CREATE INDEX IF NOT EXISTS idx_website_publish_requests_status
  ON website_publish_requests (status, requested_at DESC);

-- 8. Website Version History (immutable snapshots for audit & rollback).
CREATE TABLE IF NOT EXISTS website_versions (
  id text PRIMARY KEY,
  institute_id text NOT NULL REFERENCES institute_websites(institute_id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  template_family text NOT NULL REFERENCES website_templates(key),
  organization_type_code text REFERENCES organization_types(code),
  snapshot_json jsonb NOT NULL,
  published_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institute_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_website_versions_institute
  ON website_versions (institute_id, version_number DESC);

-- 9. Expand institute_website_events action check so Super Admin builder decisions
-- (published, under_review, changes_requested, reactivated), rollbacks, custom domain,
-- and white-label branding events succeed cleanly.
ALTER TABLE institute_website_events DROP CONSTRAINT IF EXISTS institute_website_events_action_check;
ALTER TABLE institute_website_events ADD CONSTRAINT institute_website_events_action_check
  CHECK (action IN (
    'username_requested', 'activation_requested', 'approved', 'rejected', 'suspended', 'restored', 'unpublished',
    'published', 'under_review', 'changes_requested', 'reactivated', 'version_rolled_back',
    'custom_domain_requested', 'custom_domain_approved', 'custom_domain_rejected',
    'branding_removal_requested', 'branding_removed', 'branding_removal_rejected'
  ));
