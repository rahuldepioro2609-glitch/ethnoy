-- BalaTalent.ai: Allow 'google_oauth' session verification evidence for direct Gmail Sign-In/Sign-Up.
-- Additive, idempotent, re-runnable migration. Must run before databaseGrantsMigration.sql.
-- Main Exam portal Google OAuth flow remains strictly unchanged (never issues 'google_oauth').

ALTER TABLE auth_session_verifications DROP CONSTRAINT IF EXISTS auth_session_verifications_method_check;
ALTER TABLE auth_session_verifications ADD CONSTRAINT auth_session_verifications_method_check CHECK (
  method IN ('sms_otp', 'email_otp', 'password', 'google_oauth')
);
