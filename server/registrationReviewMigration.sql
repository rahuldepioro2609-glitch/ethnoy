-- ELTNOY Complete Institute Registration Review & Document/Payment Verification Fix.
-- Additive and idempotent: expands institution_documents categories, adds original_filename
-- to institution_document_versions, and creates institute_registration_reviews and
-- institute_registration_activity.

ALTER TABLE institution_document_versions
  ADD COLUMN IF NOT EXISTS original_filename text;

DO $$
DECLARE
  constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'institution_documents'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%category%'
  LOOP
    EXECUTE format('ALTER TABLE institution_documents DROP CONSTRAINT IF EXISTS %I', constraint_name);
  END LOOP;
END $$;

ALTER TABLE institution_documents
  ADD CONSTRAINT institution_documents_category_check CHECK (category IN (
    'Registration Certificate',
    'Institution Recognition Certificate',
    'PAN Card',
    'Address Proof',
    'Affiliation / Recognition Certificate',
    'Authorized Person’s ID Proof',
    'Institute Logo',
    'Seal / Stamp',
    'Digital Signature',
    'Other Supporting Document'
  ));

CREATE TABLE IF NOT EXISTS institute_registration_reviews (
  institution_id text PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  pan_number text,
  gst_number text,
  establishment_year text,
  city text,
  alternate_mobile text,
  alternate_email text,
  review_status text NOT NULL DEFAULT 'pending_verification' CHECK (
    review_status IN ('pending_verification', 'under_review', 'changes_requested', 'approved', 'rejected')
  ),
  admin_remarks text,
  requested_changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  reviewed_by text REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS institute_registration_reviews_status_idx
  ON institute_registration_reviews(review_status, updated_at DESC);

CREATE TABLE IF NOT EXISTS institute_registration_activity (
  id text PRIMARY KEY,
  institution_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action text NOT NULL,
  summary text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_id text REFERENCES users(id) ON DELETE RESTRICT,
  actor_role text NOT NULL,
  actor_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS institute_registration_activity_inst_idx
  ON institute_registration_activity(institution_id, created_at DESC);
