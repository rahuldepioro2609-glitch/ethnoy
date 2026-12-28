-- ELTNOY MCQ Cast Student Portal — Additive Schema Upgrade (v1)
-- Adds mobile number & academy preference columns to mcq_studio_students.
-- Safe, idempotent, re-runnable. Preserves all existing student rows and credentials.

ALTER TABLE mcq_studio_students
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS phone_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS selected_channel_handle text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mcq_studio_students_phone_unique
  ON mcq_studio_students (phone)
  WHERE phone IS NOT NULL AND phone <> '';
