-- Final migration (S-1 phase 1A, OD-P2): least-privilege grants for the application roles.
--
-- Execution semantics
-- - Runs as the object owner: the eltnoy_migrator login, whose sessions start as eltnoy_owner
--   (ALTER ROLE eltnoy_migrator SET role = 'eltnoy_owner'), after every other file in
--   MIGRATION_FILES, inside the same single migration transaction.
-- - Prerequisite: server/databaseRoleBootstrap.sql, run once by the bootstrap superuser, which
--   creates the roles, limits database CONNECT, and transfers ownership of the public schema and
--   every existing object to eltnoy_owner.
-- - Before that bootstrap has run (no eltnoy_* roles), this file changes nothing and only raises
--   a NOTICE, so it is safe in the current superuser deployment.
-- - Once the roles exist it fails closed: it refuses to run as any role other than eltnoy_owner or
--   a superuser, refuses objects not owned by eltnoy_owner, refuses unsafe role attributes or
--   memberships, and refuses any table or sequence missing from the manifests below.
-- - Idempotent: every run revokes and re-grants each listed table, so the final privileges equal
--   the manifest exactly. No data, ownership or role attributes are changed.
--
-- Manifest rules (checked by server/databaseGrants.test.ts)
-- - Every existing table in schema public appears exactly once in the table manifest. The four
--   legacy Render entries below are optional: if present they stay inaccessible to the app; if absent
--   they are skipped.
-- - Allowed table privileges are SELECT, INSERT and UPDATE only. Never TRUNCATE, REFERENCES or
--   TRIGGER: the API never truncates or runs DDL. DELETE is refused on every table except exactly
--   one, student_registration_claims (AUTH C1, approved): the API deletes only expired, unconsumed
--   registration claims there. No other table may ever be granted DELETE (enforced below).
-- - A table with an empty privilege string is deliberately retained but inaccessible to the API.
--   The four legacy production tables have no references in current source; when present their data
--   stays preserved, and they can be reviewed separately before any future feature uses them.
-- - update_columns lists column-level UPDATE grants. Since OD-P4 no table has table-wide UPDATE:
--   each list is exactly the columns the server code assigns (UPDATE ... SET and
--   INSERT ... ON CONFLICT DO UPDATE SET). SELECT ... FOR UPDATE / FOR SHARE needs UPDATE on at
--   least one column, which every locked table has. Column-only UPDATE also denies the API role
--   LOCK TABLE ... ACCESS EXCLUSIVE (PostgreSQL 17: every explicit LOCK mode other than ACCESS SHARE
--   and ROW EXCLUSIVE needs table-level UPDATE, DELETE, TRUNCATE or MAINTAIN).
-- - AUTH C1 locking note (student_registration_claims). A normal DELETE takes only a ROW EXCLUSIVE
--   table-level lock plus row-level locks on the rows it deletes; it never takes ACCESS EXCLUSIVE.
--   But the table-level DELETE grant also lets eltnoy_app request an explicit LOCK TABLE in any mode
--   on this one table, including ACCESS EXCLUSIVE. Application code never issues LOCK TABLE; a misused
--   or compromised application role could block all reads and writes on student_registration_claims
--   (and so Student registration) until its transaction ends. No other table is affected.
-- - Lock-only grants: institution_documents is immutable (OD-P3,
--   institutionDocumentsImmutabilityMigration.sql), yet its replacement path locks rows with
--   SELECT ... FOR UPDATE, which needs UPDATE on one column. That column grant is allowed only
--   while the always-reject UPDATE/DELETE and TRUNCATE triggers exist and are enabled; otherwise
--   this migration fails.
-- - Every sequence in schema public must appear in the sequence manifest (currently none).

DO $grants$
DECLARE
  roles_ready boolean;
  r record;
  missing text;
  stale text;
  unowned text;
  col text;
  cols text;
  i int;
  manifested text[] := ARRAY[]::text[]; -- all manifest rows, including optional legacy entries
  legacy_optional text[] := ARRAY[
    'answer_key_objection_windows', 'answer_key_objections', 'auth_tokens', 'institute_domains', 'uploaded_files'
  ]::text[];
  tbls text[] := ARRAY[]::text[];        -- existing tables to receive manifest privileges
  privs text[] := ARRAY[]::text[];       -- parallel arrays (no temporary objects: TEMPORARY is revoked)
  colsets text[] := ARRAY[]::text[];
BEGIN
  SELECT count(*) = 6 INTO roles_ready
    FROM pg_roles
   WHERE rolname IN ('eltnoy_owner', 'eltnoy_migrator', 'eltnoy_app',
                     'eltnoy_audit_writer', 'eltnoy_audit_reader', 'eltnoy_audit_verifier');
  IF NOT roles_ready THEN
    RAISE NOTICE 'databaseGrantsMigration: eltnoy_* roles are not provisioned; no privileges were changed. Run server/databaseRoleBootstrap.sql first.';
    RETURN;
  END IF;

  -- Execution role
  IF current_user <> 'eltnoy_owner' AND NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'databaseGrantsMigration must run as eltnoy_owner (via eltnoy_migrator), not as %', current_user;
  END IF;

  -- Role safety: the application and audit roles must never be privileged or members of the owner.
  SELECT string_agg(rolname, ', ' ORDER BY rolname) INTO unowned
    FROM pg_roles
   WHERE rolname IN ('eltnoy_owner', 'eltnoy_migrator', 'eltnoy_app', 'eltnoy_audit_writer', 'eltnoy_audit_reader', 'eltnoy_audit_verifier')
     AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls);
  IF unowned IS NOT NULL THEN
    RAISE EXCEPTION 'unsafe role attributes (superuser, createrole, createdb, replication or bypassrls) on: %', unowned;
  END IF;
  IF (SELECT rolcanlogin FROM pg_roles WHERE rolname = 'eltnoy_owner') THEN
    RAISE EXCEPTION 'eltnoy_owner must be NOLOGIN';
  END IF;
  IF pg_has_role('eltnoy_app', 'eltnoy_owner', 'MEMBER') OR pg_has_role('eltnoy_app', 'eltnoy_migrator', 'MEMBER')
     OR pg_has_role('eltnoy_audit_verifier', 'eltnoy_owner', 'MEMBER') THEN
    RAISE EXCEPTION 'eltnoy_app and eltnoy_audit_verifier must not be members of eltnoy_owner or eltnoy_migrator';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_auth_members m
              WHERE m.roleid = 'eltnoy_owner'::regrole AND m.member = 'eltnoy_migrator'::regrole AND m.inherit_option) THEN
    RAISE EXCEPTION 'eltnoy_migrator must hold eltnoy_owner WITH INHERIT FALSE';
  END IF;

  -- Ownership: every object in public must already belong to eltnoy_owner (bootstrap transfers it).
  IF (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'public') <> 'eltnoy_owner' THEN
    RAISE EXCEPTION 'schema public must be owned by eltnoy_owner; run server/databaseRoleBootstrap.sql';
  END IF;
  SELECT string_agg(c.relname || ' (' || pg_get_userbyid(c.relowner) || ')', ', ' ORDER BY c.relname) INTO unowned
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
     AND pg_get_userbyid(c.relowner) <> 'eltnoy_owner';
  IF unowned IS NOT NULL THEN
    RAISE EXCEPTION 'objects not owned by eltnoy_owner: %', unowned;
  END IF;
  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO unowned
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND pg_get_userbyid(p.proowner) <> 'eltnoy_owner';
  IF unowned IS NOT NULL THEN
    RAISE EXCEPTION 'functions not owned by eltnoy_owner: %', unowned;
  END IF;

  -- Coverage: every relation must be in the table manifest, and every manifest entry must exist.
  FOR r IN SELECT * FROM (VALUES
('admit_cards',                          'SELECT, INSERT',         ARRAY['roll_number', 'exam_date', 'reporting_time', 'gate_closing_time', 'exam_timing', 'center_code', 'center_name', 'center_address', 'published_at']::text[]),
    ('answer_key_questions',                 'SELECT, INSERT',         ARRAY['subject', 'question_text', 'options', 'official_key', 'explanation', 'is_published']),
    ('applications',                         'SELECT, INSERT',         ARRAY['status', 'user_id', 'ownership_verified_at', 'ownership_verified_by', 'ownership_verification_method', 'receipt_emailed_at']),
    ('auth_sessions',                        'SELECT, INSERT',         ARRAY['revoked_at']),
    ('center_checkins',                      'SELECT, INSERT',         ARRAY['status', 'note', 'updated_by', 'updated_at']),
    ('exams',                                'SELECT, INSERT',         ARRAY['name', 'category', 'target_audience', 'registration_start', 'registration_end', 'exam_date', 'time_zone', 'fee', 'duration', 'mode', 'shifts', 'is_published', 'updated_at']),
    ('feedback',                             'SELECT, INSERT',         ARRAY['status', 'resolution_note']),
    ('institute_forms',                      'SELECT, INSERT',         ARRAY['status', 'reviewed_by', 'reviewed_at']),
    ('institute_profile_changes',            'SELECT, INSERT',         ARRAY['status', 'reviewed_by', 'reviewed_at', 'fields', 'current_values', 'requested_values', 'reason', 'rejection_reason', 'clarification_message', 'clarification_response', 'updated_at']),
    ('institute_resubmissions',              'SELECT, INSERT',         NULL),
    ('institute_status_history',             'SELECT, INSERT',         NULL),
    ('institute_wallet_entries',             'SELECT, INSERT',         NULL),
    ('institute_withdrawals',                'SELECT, INSERT',         ARRAY['status', 'transfer_reference', 'reviewed_by', 'reviewed_at']),
    ('institution_document_review_history',  'SELECT, INSERT',         NULL),
    ('institution_document_versions',        'SELECT, INSERT',         NULL),
    ('institution_documents',                'SELECT, INSERT',         ARRAY['created_at']),  -- lock-only: every UPDATE is rejected by trigger (OD-P3)
    ('institution_submission_capabilities',  'SELECT, INSERT',         ARRAY['revoked_at']),
    ('institution_submission_cycles',        'SELECT, INSERT',         ARRAY['status', 'closed_at']),
    ('mock_exam_attempts',                   'SELECT, INSERT',         NULL),
    ('online_exam_attempts',                 'SELECT, INSERT',         ARRAY['responses', 'score', 'submitted_at']),
    ('online_exam_questions',                'SELECT, INSERT',         ARRAY['exam_name', 'duration_minutes', 'section', 'question_text', 'options', 'correct_option', 'points', 'is_published']),
    ('portal_notices',                       'SELECT, INSERT',         ARRAY['is_published', 'published_at']),
    ('published_results',                    'SELECT, INSERT',         ARRAY['application_number', 'date_of_birth', 'scorecard', 'is_published', 'published_at']),
    ('users',                                'SELECT, INSERT',         ARRAY['account_status', 'display_name', 'contact_email', 'registration_number', 'registered_address', 'website']),
    -- AUTH-1 (authVerificationMigration.sql). UPDATE columns are exactly those the server assigns;
    -- append-only auth_verification_events and the insert-only tables get none.
    ('account_contacts',                     'SELECT, INSERT',         ARRAY['destination', 'verified_at']),
    ('auth_session_verifications',           'SELECT, INSERT',         NULL),
    ('auth_verification_events',             'SELECT, INSERT',         NULL),
    -- A-11 platform audit trail (auditEventsMigration.sql): append-only, so INSERT and SELECT only.
    -- SELECT serves the Super Admin viewer; A-12 (Super Admin only) is enforced by the API routes.
    ('audit_events',                         'SELECT, INSERT',         NULL),
    -- Merit List Engine foundation (meritListMigration.sql): append-only draft versions.
    ('merit_list_snapshots',                 'SELECT, INSERT',         NULL),
    ('google_identities',                    'SELECT, INSERT',         NULL),
    ('institute_verifications',              'SELECT, INSERT',         ARRAY['mobile_destination', 'mobile_verified_at', 'email_destination', 'email_verified_at', 'updated_at', 'institutional_status', 'institutional_decided_at', 'institutional_decided_by', 'suspended_at', 'suspended_by']),
    ('oauth_states',                         'SELECT, INSERT',         ARRAY['consumed_at']),
    ('verification_challenges',              'SELECT, INSERT',         ARRAY['destination', 'code_hash', 'code_expires_at', 'send_count', 'last_sent_at', 'attempts', 'consumed_at']),
    -- AUTH C1 (studentRegistrationClaimsMigration.sql). consumed_at is the only assigned column (it
    -- also permits the completion's SELECT ... FOR UPDATE); DELETE is for expired-claim cleanup only.
    ('student_registration_claims',          'SELECT, INSERT, DELETE', ARRAY['consumed_at']),
    -- AUTH C1.8, MFA Phase 2 (adminMfaMigration.sql). No DELETE anywhere. UPDATE columns are only the
    -- state columns each workflow sets; identity, secret, hash and time-of-creation columns are never
    -- updatable. Triggers stamp every state time from the database clock (decided_at needs no grant
    -- at all) and make finished states final. auth_session_mfa_verifications is insert-only.
    ('admin_mfa_challenges',                 'SELECT, INSERT',         ARRAY['attempts', 'enrolment_ticket_id', 'consumed_at', 'consumed_reason']),
    ('admin_mfa_enrolment_tickets',          'SELECT, INSERT',         ARRAY['used_at', 'revoked_at']),
    ('admin_mfa_factors',                    'SELECT, INSERT',         ARRAY['last_used_step', 'disabled_at', 'disabled_by', 'disabled_via']),
    ('admin_mfa_recovery_codes',             'SELECT, INSERT',         ARRAY['used_at', 'revoked_at']),
    ('admin_mfa_reset_requests',             'SELECT, INSERT',         ARRAY['status', 'decided_by', 'decided_verification_id', 'decision_reason', 'ticket_id']),
    ('auth_session_mfa_verifications',       'SELECT, INSERT',         NULL),
    -- SM-1 Platform Staff. The catalogue and role-permission join stay read-only and empty until
    -- their policy is approved. All account/session changes use narrow state-column UPDATE grants.
    ('platform_staff_departments',           'SELECT, INSERT',         NULL),
    ('platform_staff_roles',                'SELECT, INSERT',         NULL),
    ('platform_staff_permission_catalogue', 'SELECT',                 NULL),
    ('platform_staff_role_permissions',     'SELECT',                 NULL),
    ('platform_staff_accounts',             'SELECT, INSERT',         ARRAY['password_hash', 'must_change_password', 'status', 'department_id', 'deactivated_at', 'deactivated_by']),
    ('platform_staff_account_roles',        'SELECT, INSERT',         ARRAY['revoked_at', 'revoked_by']),
    ('platform_staff_sessions',             'SELECT, INSERT',         ARRAY['revoked_at']),
    ('platform_staff_audit_events',         'SELECT, INSERT',         NULL),
    -- SM-1 Organization Staff. Predefined role templates are migration-seeded and API read-only.
    -- SMS verification remains unavailable until an approved provider is configured.
    ('org_staff_role_templates',            'SELECT',                 NULL),
    ('org_staff_members',                  'SELECT, INSERT',         ARRAY['password_hash', 'accepted_at', 'status', 'activated_at', 'activated_by', 'email', 'mobile', 'department_id', 'designation', 'status_reason', 'suspended_at', 'removed_at', 'version', 'updated_at']),
    ('org_staff_invitations',              'SELECT, INSERT',         ARRAY['used_at', 'revoked_at']),
    ('org_staff_member_roles',             'SELECT, INSERT',         ARRAY['revoked_at', 'revoked_by']),
    ('org_staff_sessions',                 'SELECT, INSERT',         ARRAY['revoked_at']),
    ('org_staff_audit_events',             'SELECT, INSERT',         NULL),
    ('org_staff_departments',              'SELECT, INSERT',         ARRAY['name', 'description', 'head_member_id', 'status', 'version', 'updated_at']),
    ('org_staff_custom_roles',             'SELECT, INSERT',         ARRAY['name', 'description', 'permissions', 'status', 'version', 'updated_at']),
    ('org_staff_member_custom_roles',      'SELECT, INSERT',         ARRAY['revoked_at', 'revoked_by']),
    -- Institute Workspace (Sections 01-17).
    ('institute_branches',                 'SELECT, INSERT',         ARRAY['status', 'coordinator_name', 'coordinator_email', 'updated_at']),
    -- D-02 (2026-11-27): approval and publication columns (approved_by, release_status, released_at,
    -- final_approved_by, published_at) are assigned only by the Super Admin review routes
    -- (server/instituteWorkspaceAdmin.ts); Institute routes never write them.
    ('institute_exams',                    'SELECT, INSERT',         ARRAY['lifecycle_status', 'status_reason', 'approved_by', 'updated_at', 'title', 'category', 'mode', 'eligibility', 'academic_year', 'app_open_date', 'app_close_date', 'exam_date', 'exam_time', 'duration_minutes', 'fee_paise', 'instructions', 'exam_config_json']),
    ('institute_exam_broadcasts',          'SELECT, INSERT',         NULL),
    ('institute_app_forms',                'SELECT, INSERT',         ARRAY['status', 'updated_at']),
    ('institute_candidate_applications',   'SELECT, INSERT',         ARRAY['review_status', 'review_reason', 'reviewer_id', 'updated_at']),
    ('institute_verification_logs',        'SELECT, INSERT',         NULL),
    ('institute_fee_transactions',         'SELECT, INSERT',         NULL),
    ('institute_fee_refunds',              'SELECT, INSERT',         ARRAY['status', 'approved_by', 'updated_at']),
    ('institute_admit_card_templates',     'SELECT, INSERT',         NULL),
    ('institute_hall_tickets',             'SELECT, INSERT',         ARRAY['release_status', 'released_at']),
    ('institute_questions',                'SELECT, INSERT',         ARRAY['moderation_status', 'reviewed_by', 'updated_at', 'moderation_reason', 'subject', 'topic', 'difficulty', 'question_type', 'question_text', 'options_json', 'correct_answer', 'explanation', 'marks', 'negative_marks', 'tags', 'version']),
    ('institute_question_events',          'SELECT, INSERT',         NULL),
    ('institute_question_imports',         'SELECT, INSERT',         NULL),
    ('institute_question_sets',            'SELECT, INSERT',         ARRAY['name', 'description', 'status', 'version', 'updated_at']),
    ('institute_question_set_items',       'SELECT, INSERT',         ARRAY['position', 'added_at', 'removed_at']),
    ('institute_section_papers',           'SELECT, INSERT',         ARRAY['exam_id', 'title', 'duration_minutes', 'instructions', 'sections_json', 'status', 'version', 'finalized_at', 'updated_at']),
    ('institute_section_paper_builds',     'SELECT, INSERT',         ARRAY['status', 'finalized_at']),
    ('institute_record_lists',             'SELECT, INSERT',         ARRAY['title', 'session_label', 'department', 'exam_id', 'eligibility_criteria', 'description', 'status', 'version', 'return_reason', 'submitted_merit_id', 'submitted_at', 'decided_at', 'decided_by', 'published_at', 'published_by', 'updated_at']),
    ('institute_records',                  'SELECT, INSERT',         ARRAY['candidate_name', 'student_id', 'application_id', 'roll_number', 'department', 'category', 'outcome', 'remarks', 'marks', 'max_marks', 'percentage', 'score', 'grade', 'selection_priority', 'selection_category', 'amount', 'award_title', 'position_text', 'certificate_number', 'organization', 'result_date', 'version', 'removed_at', 'updated_at']),
    ('institute_record_merit_lists',       'SELECT, INSERT',         NULL),
    ('institute_record_list_events',       'SELECT, INSERT',         NULL),
    ('institute_tenders',                  'SELECT, INSERT',         ARRAY['subject', 'question_type', 'required_count', 'easy_count', 'medium_count', 'hard_count', 'marks_per_question', 'negative_marks', 'deadline', 'topics', 'instructions', 'languages', 'setter_requirements', 'status', 'status_reason', 'updated_at']),
    ('institute_tender_events',            'SELECT, INSERT',         NULL),
    ('institute_paper_versions',           'SELECT, INSERT',         ARRAY['status', 'finalized_at']),
    ('institute_paper_blueprints',         'SELECT, INSERT',         ARRAY['is_locked', 'locked_by', 'locked_at']),
    ('institute_cbt_sessions',             'SELECT, INSERT',         NULL),
    ('institute_cbt_incidents',            'SELECT, INSERT',         ARRAY['review_status', 'review_reason', 'reviewed_by']),
    ('institute_exam_results',             'SELECT, INSERT',         ARRAY['candidate_name', 'raw_score', 'max_score', 'percentage', 'qualifying_status', 'evaluation_status', 'version', 'final_approved_by', 'published_at', 'updated_at']),
    ('institute_result_appeals',           'SELECT, INSERT',         NULL),
    ('institute_saved_reports',            'SELECT, INSERT',         NULL),
    ('institute_attendance_logs',          'SELECT, INSERT',         NULL),
    ('institute_interviews',               'SELECT, INSERT',         ARRAY['status', 'scheduled_date', 'start_time', 'end_time', 'panel_name', 'panelist_names', 'updated_at']),  -- cancel and reschedule
    ('institute_interview_scorecards',     'SELECT, INSERT',         NULL),
    ('institute_interview_changes',        'SELECT, INSERT',         NULL),  -- append-only history
    ('institute_training_courses',         'SELECT, INSERT',         NULL),
    ('institute_training_sessions',        'SELECT, INSERT',         NULL),
    ('institute_training_enrollments',     'SELECT, INSERT',         NULL),  -- certificates refused until verifiable (R-13)
    ('institute_support_tickets',          'SELECT, INSERT',         ARRAY['status', 'priority', 'updated_at']),  -- status set by ELTNOY support; an Institute reply reopens
    ('institute_support_messages',         'SELECT, INSERT',         NULL),  -- append-only conversation and status history
    ('institute_support_attachments',      'SELECT, INSERT',         NULL),
    ('institute_verification_certificates', 'SELECT, INSERT',        ARRAY['status', 'revoked_at', 'revoked_by', 'revoke_reason']),  -- revoke only (trigger)
    ('institute_compliance_records',       'SELECT, INSERT',         NULL),  -- append-only
    ('institute_identity_profiles',        'SELECT, INSERT',         ARRAY['institute_type', 'recognition_authority', 'registration_date', 'authorized_person_name', 'authorized_person_designation', 'source_change_id', 'updated_at', 'affiliation_details', 'state', 'district', 'pin_code', 'official_phone', 'head_name', 'head_designation', 'authorized_person_email', 'authorized_person_phone']),
    ('institute_profile_change_events',    'SELECT, INSERT',         NULL),  -- append-only request timeline
    ('institute_profile_change_documents', 'SELECT, INSERT',         NULL),
    ('portal_notifications',               'SELECT, INSERT',         ARRAY['read_at']),
    ('institute_websites',                 'SELECT, INSERT',         ARRAY['slug', 'requested_slug', 'status', 'title', 'tagline', 'about', 'site_template', 'organization_type_code', 'template_family', 'publish_status', 'completion_percent', 'live_version', 'custom_domain', 'custom_domain_status', 'custom_domain_utr', 'branding_removed', 'branding_removal_status', 'branding_removal_utr', 'branding_removal_payer_name', 'branding_removal_payment_date', 'branding_removal_note', 'social_links', 'important_links', 'show_sections', 'status_reason', 'reviewed_by', 'reviewed_at', 'activated_at', 'version', 'updated_at']),
    ('institute_website_media',            'SELECT, INSERT',         ARRAY['removed_at']),  -- soft removal only
    ('institute_website_notices',          'SELECT, INSERT',         ARRAY['title', 'body', 'link_url', 'is_published', 'published_at', 'removed_at', 'updated_at']),
    ('institute_website_events',           'SELECT, INSERT',         NULL),  -- append-only history
    ('platform_support_settings',          'SELECT, INSERT',         ARRAY['support_email', 'support_phone', 'faq_url', 'guides_url', 'videos_url', 'updated_by', 'updated_at']),
    -- Subscription & Payments module (subscriptionMigration.sql, 12 tables).
    ('subscription_packages',              'SELECT, INSERT',         ARRAY['name', 'validity_years', 'base_fee_paise', 'badge_text', 'benefit_highlight', 'future_service_discount_percent', 'is_highlighted', 'is_active', 'updated_by', 'updated_at']),
    ('subscription_settings',              'SELECT, INSERT',         ARRAY['upi_id', 'upi_payee_name', 'gst_rate_bps', 'domain_renewal_fee_paise', 'payment_instructions', 'is_active', 'qr_image_url', 'updated_by', 'updated_at']),
    ('superadmin_payment_settings_history', 'SELECT, INSERT',        NULL),
    ('examination_wizard_progress',        'SELECT, INSERT',         ARRAY['current_step', 'details_completed', 'form_completed', 'eligibility_completed', 'setup_completed', 'preview_completed', 'details_saved_at', 'form_saved_at', 'eligibility_saved_at', 'setup_saved_at', 'preview_saved_at', 'last_validated_at', 'updated_at']),
    ('service_pricing',                    'SELECT, INSERT',         ARRAY['service_name', 'pricing_mode', 'percentage_bps', 'flat_amount_paise', 'gst_applicable', 'display_label', 'is_active', 'updated_by', 'updated_at']),
    ('institute_subscriptions',            'SELECT, INSERT',         ARRAY['package_id', 'package_code', 'package_name', 'validity_years', 'status', 'starts_at', 'expires_at', 'latest_payment_id', 'verified_by', 'verified_at', 'future_service_discount_percent', 'updated_at']),
    ('subscription_payments',              'SELECT, INSERT',         ARRAY['status', 'admin_note', 'rejection_reason', 'verified_by', 'verified_at', 'updated_at']),
    ('payment_receipts',                   'SELECT, INSERT',         NULL),  -- append-only uploaded receipt metadata
    ('payment_verifications',              'SELECT, INSERT',         NULL),  -- append-only Super Admin verification history
    ('payment_transactions',               'SELECT, INSERT',         NULL),  -- append-only verified financial ledger
    ('payment_audit_logs',                 'SELECT, INSERT',         NULL),  -- append-only payment audit trail
    ('subscription_renewals',              'SELECT, INSERT',         NULL),  -- append-only activation & renewal history
    ('domain_renewals',                    'SELECT, INSERT',         ARRAY['domain_label', 'next_renewal_due_at', 'annual_fee_paise', 'status', 'last_renewed_at', 'notes', 'updated_by', 'updated_at']),
    ('institute_homepage_listings',        'SELECT, INSERT',         ARRAY['is_eligible', 'is_approved', 'is_visible', 'display_order', 'tagline_override', 'approved_by', 'approved_at', 'updated_by', 'updated_at']),
    -- Single-use Form-Fee Coupons (clientFeaturesMigration.sql, separate from Institute Subscriptions).
    ('form_fee_coupons',                   'SELECT, INSERT',         ARRAY['status', 'redeemed_at', 'redeemed_by_user_id', 'redeemed_application_id', 'updated_at']),
    -- Multi-Organization Website Builder (websiteBuilderMigration.sql, 7 tables).
    ('organization_types',                 'SELECT',                 ARRAY['next_sequence']),
    ('institute_identifiers',              'SELECT, INSERT',         NULL),
    ('website_templates',                  'SELECT',                 NULL),
    ('website_content',                    'SELECT, INSERT',         ARRAY['draft_json', 'published_json', 'updated_at']),
    ('website_domains',                    'SELECT, INSERT',         ARRAY['username', 'primary_domain', 'custom_domain', 'domain_status', 'valid_until', 'annual_renewal_fee_paise', 'updated_at']),
    ('website_publish_requests',           'SELECT, INSERT',         ARRAY['status', 'completion_percent', 'missing_items', 'reviewer_id', 'review_note', 'requested_at', 'reviewed_at', 'published_at', 'updated_at']),
    ('website_versions',                   'SELECT, INSERT',         NULL),
    -- Institute Registration Review & Activity Log (registrationReviewMigration.sql, 2 tables).
    ('institute_registration_reviews',     'SELECT, INSERT',         ARRAY['pan_number', 'gst_number', 'establishment_year', 'city', 'alternate_mobile', 'alternate_email', 'review_status', 'admin_remarks', 'requested_changes', 'reviewed_by', 'reviewed_at', 'updated_at']),
    ('institute_registration_activity',    'SELECT, INSERT',         NULL),
    -- NGO Portal Phase 1 (ngoPortalMigration.sql, 9 tables). Least-privilege column-only UPDATE grants.
    ('ngo_user_documents',                 'SELECT, INSERT',         ARRAY['verified']),
    ('student_profiles',                   'SELECT, INSERT',         ARRAY['institute_id', 'date_of_birth', 'gender', 'father_name', 'mother_name', 'mobile', 'alternate_mobile', 'aadhaar_last4', 'aadhaar_hash', 'category', 'referral_code', 'profile_photo_document_id', 'address', 'state', 'district', 'city', 'pin_code', 'education_level', 'class_or_course', 'institution_name', 'board_or_university', 'academic_year', 'previous_qualification', 'academic_score', 'profile_completion_pct', 'verification_status', 'updated_at']),
    ('volunteer_profiles',                 'SELECT, INSERT',         ARRAY['institute_id', 'date_of_birth', 'gender', 'profile_photo_document_id', 'address', 'state', 'district', 'city', 'pin_code', 'qualification', 'occupation', 'skills', 'experience', 'interests', 'preferred_location', 'availability', 'verification_status', 'updated_at']),
    ('ngo_memberships',                    'SELECT, INSERT',         ARRAY['category', 'fee_paise', 'utr_number', 'applicant_name', 'mobile', 'email', 'application_data', 'status', 'reviewed_by', 'issued_at', 'expires_at', 'is_lifetime', 'validity_label', 'date_of_birth', 'photo_data_url', 'password_hash', 'last_login_at', 'login_count', 'renewal_reminder_sent_at', 'renewal_reminder_for_expires_at', 'renewal_count', 'last_renewed_at', 'updated_at']),
    ('ngo_member_sessions',                'SELECT, INSERT',         ARRAY['revoked_at']),
    ('ngo_program_applications',           'SELECT, INSERT',         ARRAY['status', 'review_notes', 'reviewed_by', 'updated_at']),
    ('ngo_contact_enquiries',              'SELECT, INSERT',         ARRAY['status', 'admin_notes', 'updated_at']),
    ('ngo_volunteer_assignments',          'SELECT, INSERT',         ARRAY['status', 'hours_logged', 'activity_notes', 'updated_at']),
    ('ngo_certificates',                   'SELECT, INSERT',         NULL),
    ('ngo_notifications',                  'SELECT, INSERT',         ARRAY['is_read']),
    ('ngo_donations',                      'SELECT, INSERT',         ARRAY['status', 'utr_number', 'wallet_entry_id', 'verified_by', 'verified_at', 'review_notes', 'razorpay_payment_id', 'razorpay_signature', 'updated_at']),
    ('ngo_scholarship_email_otps',         'SELECT, INSERT',         ARRAY['attempts', 'verified_at']),
    ('eltnoy_platform_wallet_entries',     'SELECT, INSERT',         NULL),
    ('ngo_team_members',                   'SELECT, INSERT',         ARRAY['full_name', 'designation', 'photo_url', 'bio', 'display_order', 'is_active', 'removed_at', 'updated_at']),
    ('ngo_success_stories',                'SELECT, INSERT',         ARRAY['title', 'summary', 'student_name', 'image_url', 'video_url', 'display_order', 'is_published', 'published_at', 'removed_at', 'updated_at']),
    ('ngo_latest_updates',                 'SELECT, INSERT',         ARRAY['title', 'category', 'summary', 'badge_text', 'link_url', 'published_date', 'is_published', 'removed_at', 'updated_at']),
    ('ngo_staff_members',                  'SELECT, INSERT',         ARRAY['full_name', 'mobile', 'email', 'designation', 'department', 'location', 'role_label', 'password_hash', 'status', 'status_reason', 'last_login_at', 'login_count', 'approved_by', 'approved_at', 'updated_at']),
    ('ngo_staff_sessions',                 'SELECT, INSERT',         ARRAY['revoked_at']),
    ('ngo_staff_reports',                  'SELECT, INSERT',         ARRAY['status', 'review_notes', 'reviewed_by', 'updated_at']),
    ('marketing_enquiries',                'SELECT, INSERT',         ARRAY['visitor_name', 'phone', 'email', 'organization_type', 'plan_interest', 'start_timeline', 'address', 'city', 'state', 'pin_code', 'demo_date', 'demo_time', 'status', 'follow_up_date', 'next_follow_up_date', 'reminder_note', 'report_notes', 'updated_by', 'updated_at']),
    ('ngo_live_meetings',                  'SELECT, INSERT',         ARRAY['title', 'description', 'host_name', 'allowed_roles', 'passcode', 'require_verified_id', 'status', 'scheduled_at', 'started_at', 'ended_at', 'updated_at']),
    ('ngo_live_meeting_attendees',         'SELECT, INSERT',         ARRAY['left_at']),
    ('ngo_crowdfunding_campaigns',         'SELECT, INSERT',         ARRAY['title', 'pillar', 'summary', 'story', 'image_url', 'goal_paise', 'raised_paise', 'supporters_count', 'suggested_amount_inr', 'beneficiary_info', 'end_date', 'status', 'is_featured', 'updated_at']),
    -- Unified School (ET-001) & Academy (ET-005) ERP + LMS + Live E-Class (erpLmsMigration.sql, 5 tables).
    ('institute_erp_lms_records',          'SELECT, INSERT',         ARRAY['col1', 'col2', 'col3', 'col4', 'col5', 'status', 'removed_at', 'updated_by', 'updated_at']),
    ('institute_eclass_settings',          'SELECT, INSERT',         ARRAY['institute_name', 'center_code', 'city', 'batch_title', 'instructor_name', 'monthly_fee_inr', 'yearly_fee_inr', 'recording_credits', 'is_public', 'updated_by', 'updated_at']),
    ('institute_eclass_sessions',          'SELECT, INSERT',         ARRAY['status', 'ended_at', 'updated_at']),
    ('institute_eclass_credit_ledger',     'SELECT, INSERT',         NULL),
    ('institute_eclass_enrollments',       'SELECT, INSERT',         NULL),
    ('ngo_sidebar_promo_ads',              'SELECT, INSERT',         ARRAY['badge', 'tag', 'title', 'subtitle', 'cta_label', 'target_section_id', 'external_url', 'image_url', 'gradient', 'accent_cls', 'sponsor_name', 'monthly_rate_inr', 'display_order', 'is_active', 'clicks_count', 'starts_at', 'ends_at', 'updated_by', 'updated_at']),
    ('ngo_revenue_orders',                 'SELECT, INSERT',         ARRAY['status', 'admin_notes', 'reviewed_by', 'reviewed_at', 'updated_at']),
    -- Institute LMS Hub & server-verified storage payment lifecycle (lmsStoragePaymentsMigration.sql, 3 tables).
    ('institute_lms_hub',                    'SELECT, INSERT',         ARRAY['state_json', 'updated_at']),
    ('institute_lms_storage_orders',         'SELECT, INSERT',         ARRAY['status', 'gateway_payment_id', 'verification_source', 'failure_reason', 'refund_reason', 'verified_by', 'verified_at', 'fulfilled_at', 'refunded_at', 'expires_at', 'updated_at']),
    ('institute_lms_storage_webhook_events', 'SELECT, INSERT',         NULL),
    -- Hospital Management System ET-003 (hospitalMigration.sql, 8 tables).
    ('hospital_doctors',                     'SELECT, INSERT',         ARRAY['full_name', 'department', 'specialization', 'assignment', 'duty_status', 'phone', 'email', 'updated_at', 'removed_at']),
    ('hospital_wards',                       'SELECT, INSERT',         ARRAY['ward_name', 'ward_type', 'total_beds', 'occupied_beds', 'notes', 'updated_at', 'removed_at']),
    ('hospital_patients',                    'SELECT, INSERT',         ARRAY['full_name', 'age', 'gender', 'phone', 'blood_group', 'address', 'updated_at', 'removed_at']),
    ('hospital_opd_visits',                  'SELECT, INSERT',         ARRAY['doctor_id', 'department', 'visit_category', 'service_type', 'status', 'visit_at', 'notes', 'updated_at', 'removed_at']),
    ('hospital_lab_orders',                  'SELECT, INSERT',         ARRAY['doctor_id', 'department', 'test_name', 'lab_category', 'priority', 'status', 'result_summary', 'updated_at', 'removed_at']),
    ('hospital_admissions',                  'SELECT, INSERT',         ARRAY['ward_id', 'doctor_id', 'bed_number', 'diagnosis', 'status', 'discharged_at', 'discharge_summary', 'updated_at', 'removed_at']),
    ('hospital_pharmacy_items',              'SELECT, INSERT',         ARRAY['medicine_name', 'category', 'batch_number', 'expiry_date', 'stock_qty', 'reorder_level', 'unit_price_paise', 'updated_at', 'removed_at']),
    ('hospital_bills',                       'SELECT, INSERT',         ARRAY['bill_type', 'description', 'amount_paise', 'payment_mode', 'status', 'updated_at', 'removed_at']),
    -- NGO ERP Phase 2 (ngoPortalMigration.sql, 4 tables).
    ('ngo_beneficiaries',                    'SELECT, INSERT',         ARRAY['full_name', 'category', 'phone', 'gender', 'age', 'village_or_city', 'district', 'state', 'aadhaar_last4', 'family_size', 'support_status', 'notes', 'updated_at']),
    ('ngo_relief_drives',                    'SELECT, INSERT',         ARRAY['title', 'drive_type', 'drive_date', 'location', 'lead_coordinator', 'volunteers_count', 'beneficiaries_served', 'units_distributed', 'unit_label', 'budget_paise', 'spent_paise', 'status', 'notes', 'updated_at']),
    ('ngo_grants',                           'SELECT, INSERT',         ARRAY['title', 'funder_name', 'funder_type', 'sanctioned_paise', 'received_paise', 'utilized_paise', 'start_date', 'end_date', 'uc_status', 'status', 'notes', 'updated_at']),
    ('ngo_finance_entries',                  'SELECT, INSERT',         NULL),
    -- Dedicated School Mobile App (Classplus-style: Student, Parent, Teacher, School Admin; 7 tables).
    ('school_app_accounts',                  'SELECT, INSERT',         ARRAY['full_name', 'mobile', 'email', 'password_hash', 'class_or_batch', 'roll_or_emp_code', 'linked_student_account_id', 'status', 'last_login_at', 'updated_at', 'removed_at']),
    ('school_app_sessions',                  'SELECT, INSERT',         ARRAY['revoked_at']),
    ('school_app_attendance',                'SELECT, INSERT',         ARRAY['batch_name', 'status', 'remarks', 'marked_by_account_id', 'updated_at']),
    ('school_app_homework',                  'SELECT, INSERT',         ARRAY['batch_name', 'subject', 'title', 'description', 'due_date', 'attachment_url', 'status', 'updated_at', 'removed_at']),
    ('school_app_fees',                      'SELECT, INSERT',         ARRAY['fee_title', 'term_label', 'amount_inr', 'due_date', 'status', 'payment_mode', 'receipt_ref', 'paid_at', 'updated_at']),
    ('school_app_notices',                   'SELECT, INSERT',         ARRAY['title', 'body', 'audience', 'priority', 'updated_at', 'removed_at']),
    ('school_app_report_cards',              'SELECT, INSERT',         ARRAY['exam_title', 'subject', 'marks_obtained', 'max_marks', 'grade', 'remarks', 'updated_at']),
    -- ELTNOY School Domain Foundation V2 (schoolDomainV2Migration.sql, 11 tables).
    ('school_academic_years',                'SELECT, INSERT',         ARRAY['label', 'start_date', 'end_date', 'is_current', 'status', 'updated_at']),
    ('school_class_sections',                'SELECT, INSERT',         ARRAY['academic_year_id', 'grade_name', 'section_name', 'room_label', 'class_teacher_account_id', 'status', 'updated_at']),
    ('school_subjects',                      'SELECT, INSERT',         ARRAY['name', 'code', 'icon_key', 'accent_color', 'teacher_account_id', 'status', 'updated_at']),
    ('school_enrollments',                   'SELECT, INSERT',         ARRAY['academic_year_id', 'class_section_id', 'roll_no', 'status', 'updated_at']),
    ('school_parent_links',                  'SELECT, INSERT',         ARRAY['relationship', 'status', 'verified_by_account_id', 'verified_at', 'updated_at']),
    ('school_timetable_entries',             'SELECT, INSERT',         ARRAY['class_section_id', 'class_label', 'subject_id', 'subject_name', 'teacher_account_id', 'teacher_name', 'day_of_week', 'start_time', 'end_time', 'room_label', 'entry_type', 'change_notice', 'status', 'updated_at']),
    ('school_lessons',                       'SELECT, INSERT',         ARRAY['subject_id', 'class_section_id', 'subject_name', 'class_label', 'title', 'summary', 'chapter_order', 'video_url', 'duration_label', 'notes_url', 'teacher_name', 'status', 'updated_at']),
    ('school_lesson_progress',               'SELECT, INSERT',         ARRAY['progress_pct', 'completed_at', 'updated_at']),
    ('school_homework_submissions',          'SELECT, INSERT',         ARRAY['submission_text', 'attachment_url', 'status', 'marks_awarded', 'teacher_feedback', 'reviewed_by_account_id', 'reviewed_at', 'submitted_at', 'updated_at']),
    ('school_test_attempts',                 'SELECT, INSERT',         ARRAY['answers_json', 'score', 'max_score', 'percentage', 'passed', 'status', 'submitted_at', 'updated_at']),
    ('school_audit_events',                  'SELECT, INSERT',         NULL),
    -- ELTNOY Demo Trial, Time-Slotted Demo Account & Follow-Up CRM (demoTrialsMigration.sql, 4 tables).
    ('demo_trial_otps',                      'SELECT, INSERT',         ARRAY['attempts', 'verified_at', 'verification_token_hash']),
    ('demo_trial_tickets',                   'SELECT, INSERT',         ARRAY['demo_status', 'deal_status', 'deal_amount_inr', 'deal_plan_name', 'deal_close_reason', 'deal_closed_at', 'next_followup_at', 'next_followup_note', 'rating_stars', 'rating_feedback', 'rated_at', 'brochure_sent_at', 'price_list_sent_at', 'completion_mail_sent_at', 'updated_at']),
    ('demo_trial_followups',                 'SELECT, INSERT',         NULL),
    ('demo_trial_mail_logs',                 'SELECT, INSERT',         NULL),
    -- Live Demo Availability Schedule & Admin Notification Settings (demoAvailabilityMigration.sql, 2 tables).
    ('demo_trial_availability_settings',     'SELECT, INSERT',         ARRAY['admin_notify_email', 'instant_demo_enabled', 'max_bookings_per_slot', 'disabled_weekdays', 'updated_by', 'updated_at']),
    ('demo_trial_slot_blocks',               'SELECT, INSERT',         ARRAY['is_blocked', 'note', 'updated_by', 'updated_at']),
    -- Persistent Live Meet Scheduled Meetings (liveMeetSchedulesMigration.sql).
    ('live_meet_schedules',                  'SELECT, INSERT',         ARRAY['title', 'meeting_date', 'meeting_time', 'status', 'updated_at']),
    -- Platform Staff ID Card Profiles (platformStaffIdCardsMigration.sql).
    ('platform_staff_profiles',              'SELECT, INSERT',         ARRAY['designation', 'contact_email', 'contact_phone', 'joining_date', 'photo_data_url', 'updated_at']),
    -- ELTNOY MCQCast Studio (mcqStudioMigration.sql, 19 tables).
    ('mcq_studio_teachers',                  'SELECT, INSERT',         ARRAY['first_name', 'last_name', 'full_name', 'phone', 'channel_name', 'address', 'logo_url', 'subject', 'bio', 'aadhaar_last4', 'aadhaar_hash', 'aadhaar_name', 'kyc_consent_at', 'status', 'admin_note', 'approved_at', 'updated_at']),
    ('mcq_studio_teacher_email_otps',        'SELECT, INSERT',         ARRAY['attempts', 'verified_at', 'verification_token_hash']),
    ('mcq_studio_teacher_sessions',          'SELECT, INSERT',         ARRAY['revoked_at']),
    ('mcq_studio_students',                  'SELECT, INSERT',         ARRAY['full_name', 'phone', 'phone_verified', 'phone_verified_at', 'selected_channel_handle', 'password_hash', 'email_verified', 'email_verified_at', 'free_tests_remaining', 'pass_expires_at', 'updated_at']),
    ('mcq_studio_student_email_otps',        'SELECT, INSERT',         ARRAY['attempts', 'verified_at', 'verification_token_hash']),
    ('mcq_studio_student_sessions',          'SELECT, INSERT',         ARRAY['revoked_at']),
    ('mcq_studio_student_pass_orders',       'SELECT, INSERT',         ARRAY['status', 'updated_at']),
    ('mcq_studio_student_test_ledger',       'SELECT, INSERT',         NULL),
    ('mcq_studio_wallets',                   'SELECT, INSERT',         ARRAY['free_trials_remaining', 'credits_minutes', 'credits_seconds', 'earnings_paise', 'wallet2_test_paise', 'paid_out_paise', 'storage_quota_bytes', 'storage_used_bytes', 'storage_reserved_bytes', 'total_sessions_completed', 'updated_at']),
    ('mcq_studio_sessions',                  'SELECT, INSERT',         ARRAY['status', 'is_free_trial', 'max_duration_minutes', 'current_question_index', 'revealed_option_index', 'show_explanation', 'theme_key', 'ticker_text', 'timer_seconds', 'started_at', 'ended_at', 'batch_id', 'stream_mode', 'access_mode', 'stream_key_hash', 'stream_path', 'max_concurrent_viewers', 'invite_code', 'scheduled_at', 'allow_chat', 'allow_polls', 'recording_saved_id', 'updated_at']),
    ('mcq_studio_questions',                 'SELECT, INSERT',         ARRAY['is_active']),
    ('mcq_studio_test_series',               'SELECT, INSERT',         ARRAY['title', 'question_count', 'price_paise', 'duration_minutes', 'marks_per_question', 'negative_marks', 'is_published']),
    ('mcq_studio_notes',                     'SELECT, INSERT',         NULL),
    ('mcq_studio_recharge_orders',           'SELECT, INSERT',         ARRAY['status', 'updated_at']),
    ('mcq_studio_storage_orders',            'SELECT, INSERT',         ARRAY['status', 'updated_at']),
    ('mcq_studio_recordings',                'SELECT, INSERT',         ARRAY['title', 'description', 'subject', 'course_name', 'chapter_name', 'thumbnail_url', 'media_state', 'publication_state', 'visibility', 'is_public', 'publish_at', 'published_at', 'version', 'deleted_at', 'purge_after', 'status', 'updated_at']),
    ('mcq_recording_batches',                'SELECT, INSERT, DELETE', NULL),
    ('mcq_recording_upload_sessions',        'SELECT, INSERT',         ARRAY['recording_id', 'actual_bytes', 'state', 'completed_at', 'updated_at']),
    ('mcq_recording_playback_progress',      'SELECT, INSERT',         ARRAY['resume_seconds', 'watched_seconds', 'max_position_seconds', 'completed', 'last_reported_at', 'last_seen_at']),
    ('mcq_recording_audit_events',           'SELECT, INSERT',         NULL),
    ('mcq_studio_channels',                  'SELECT, INSERT',         ARRAY['handle', 'channel_name', 'logo_url', 'tagline', 'bio', 'youtube_channel_url', 'youtube_live_url', 'youtube_live_video_id', 'banner_tagline', 'accent_color', 'is_public', 'updated_at']),
    ('mcq_studio_channel_followers',         'SELECT, INSERT',         ARRAY['status', 'updated_at']),
    ('mcq_studio_payout_requests',           'SELECT, INSERT',         ARRAY['status', 'admin_note', 'updated_at']),
    ('mcq_studio_question_folders',          'SELECT, INSERT, DELETE', ARRAY['name', 'subject', 'chapter_name', 'exam_level', 'language', 'visibility', 'is_free', 'price_paise', 'category', 'share_slug', 'shuffle_questions', 'shuffle_options', 'is_published', 'allow_pyq_purchase', 'description', 'target_question_count', 'duration_minutes', 'launch_at', 'test_mode', 'distribution_mode', 'b2b_share_percent', 'updated_at']),
    ('mcq_studio_bank_questions',            'SELECT, INSERT, DELETE', ARRAY['folder_id', 'question_text', 'options_json', 'correct_index', 'explanation', 'question_image_url', 'option_images_json', 'difficulty', 'points', 'negative_marks', 'section_name']),
    ('mcq_studio_pdf_mart',                  'SELECT, INSERT, DELETE', ARRAY['title', 'subject', 'description', 'file_url', 'default_price_paise', 'storage_key', 'original_size_bytes', 'compressed_size_bytes', 'compression_ratio_percent', 'is_active', 'author_name', 'exam_category', 'language', 'tags_json', 'collection_id', 'cover_image_url', 'page_count', 'preview_page_limit', 'allow_download', 'allow_print', 'visibility', 'student_access', 'view_count', 'updated_at']),
    ('mcq_studio_pdf_collections',           'SELECT, INSERT',         ARRAY['name', 'description', 'subject', 'exam_category', 'cover_image_url', 'sort_order', 'is_published', 'is_deleted', 'updated_at']),
    ('mcq_studio_pdf_purchases',             'SELECT, INSERT',         ARRAY['razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature', 'utr_number', 'status', 'verified_at', 'updated_at']),
    ('mcq_studio_pdf_reading_progress',      'SELECT, INSERT',         ARRAY['current_page', 'total_pages', 'progress_percent', 'last_read_at', 'updated_at']),
    ('mcq_studio_pdf_bookmarks',             'SELECT, INSERT',         ARRAY['label', 'is_deleted', 'updated_at']),
    ('mcq_studio_pdf_wishlist',              'SELECT, INSERT',         ARRAY['status', 'updated_at']),
    ('mcq_studio_pdf_storefront_settings',   'SELECT, INSERT',         ARRAY['headline', 'subheadline', 'featured_pdf_id', 'accent_color', 'show_free_shelf', 'show_popular_shelf', 'default_preview_pages', 'updated_at']),
    ('mcq_studio_lms_batches',               'SELECT, INSERT',         ARRAY['title', 'subject', 'exam_category', 'description', 'cover_image_url', 'price_paise', 'validity_days', 'max_students', 'auto_approve_free', 'status', 'updated_at']),
    ('mcq_studio_lms_enrollments',           'SELECT, INSERT',         ARRAY['status', 'payment_mode', 'amount_paise', 'utr_number', 'expires_at', 'updated_at']),
    ('mcq_studio_live_attendance',           'SELECT, INSERT',         ARRAY['last_ping_at', 'left_at', 'watch_seconds', 'device_session_id']),
    ('mcq_studio_live_polls',                'SELECT, INSERT',         ARRAY['status', 'closed_at']),
    ('mcq_studio_live_poll_votes',           'SELECT, INSERT',         NULL),
    ('mcq_studio_live_chat',                 'SELECT, INSERT',         ARRAY['is_pinned', 'is_resolved', 'is_deleted']),
    ('mcq_studio_teacher_taxonomy',          'SELECT, INSERT',         NULL),
    ('mcq_studio_mart_folders',              'SELECT, INSERT, DELETE', ARRAY['parent_folder_id', 'name', 'description', 'icon_key', 'logo_url', 'sell_b2c', 'b2c_price_paise', 'sell_b2b', 'b2b_price_paise', 'is_published', 'sort_order', 'updated_at']),
    ('mcq_studio_mart_folder_tests',         'SELECT, INSERT, DELETE', NULL),
    ('mcq_studio_question_reports',          'SELECT, INSERT',         ARRAY['status', 'resolved_at', 'resolved_by']),
    -- BalaTalent.ai Phase 003 foundation (balatalentFoundationMigration.sql, 3 tables).
    ('balatalent_profiles',                  'SELECT, INSERT',         ARRAY['institution_id', 'age_band', 'date_of_birth', 'guardian_consent_status', 'profile_visibility', 'recruitment_enabled', 'headline', 'bio', 'removed_at', 'updated_at']),
    ('balatalent_consent_records',           'SELECT, INSERT',         NULL),
    ('balatalent_jobs',                      'SELECT, INSERT',         ARRAY['status', 'result_json', 'attempts', 'run_after', 'locked_until', 'locked_by', 'last_error', 'completed_at', 'removed_at', 'updated_at']),
    -- BalaTalent.ai Phase 006 learning paths & skill graph (balatalentLearningMigration.sql, 5 tables).
    ('balatalent_skills',                    'SELECT, INSERT',         ARRAY['name', 'category', 'level', 'description', 'is_active', 'removed_at', 'updated_at']),
    ('balatalent_learning_paths',            'SELECT, INSERT',         ARRAY['title', 'summary', 'track', 'difficulty', 'estimated_hours', 'skill_ids', 'status', 'youth_safe', 'published_at', 'removed_at', 'updated_at']),
    ('balatalent_path_modules',              'SELECT, INSERT',         ARRAY['position', 'title', 'module_type', 'summary', 'estimated_minutes', 'skill_id', 'content_ref', 'is_required', 'removed_at', 'updated_at']),
    ('balatalent_learner_enrollments',       'SELECT, INSERT',         ARRAY['status', 'progress_pct', 'completed_at', 'last_activity_at', 'removed_at', 'updated_at']),
    ('balatalent_module_progress',           'SELECT, INSERT',         ARRAY['status', 'score_pct', 'time_spent_seconds', 'completed_at', 'updated_at']),
    -- BalaTalent.ai Phase 009 coding challenge bank & practice submissions (balatalentCodingMigration.sql, 3 tables).
    ('balatalent_coding_challenges',         'SELECT, INSERT',         ARRAY['title', 'statement', 'difficulty', 'allowed_languages', 'starter_code_json', 'time_limit_ms', 'memory_limit_mb', 'skill_id', 'status', 'youth_safe', 'published_at', 'removed_at', 'updated_at']),
    ('balatalent_challenge_test_cases',      'SELECT, INSERT',         ARRAY['position', 'input_text', 'expected_output', 'is_sample', 'weight', 'removed_at', 'updated_at']),
    ('balatalent_code_submissions',          'SELECT, INSERT',         ARRAY['status', 'execution_backend', 'passed_cases', 'total_cases', 'runtime_ms', 'result_summary_json', 'job_id', 'completed_at', 'updated_at']),
    -- BalaTalent.ai Phase 012 AI career mentor & study coach (balatalentMentorMigration.sql, 2 tables).
    ('balatalent_mentor_sessions',           'SELECT, INSERT',         ARRAY['title', 'status', 'message_count', 'last_message_at', 'removed_at', 'updated_at']),
    ('balatalent_mentor_messages',           'SELECT, INSERT',         NULL),
    -- BalaTalent.ai Phase 014 adult-only (18+) job & placement board (balatalentJobsBoardMigration.sql, 2 tables).
    ('balatalent_job_postings',              'SELECT, INSERT',         ARRAY['title', 'organization_name', 'job_type', 'work_mode', 'location', 'description', 'required_skills', 'stipend_or_salary_label', 'application_deadline', 'status', 'published_at', 'closed_at', 'removed_at', 'updated_at']),
    ('balatalent_job_applications',          'SELECT, INSERT',         ARRAY['status', 'reviewer_note', 'reviewed_by_user_id', 'reviewed_at', 'updated_at']),
    -- BalaTalent.ai Phase 016 CBT / MCQ skill assessment bridge (balatalentAssessmentBridgeMigration.sql, 2 tables).
    ('balatalent_skill_assessments',         'SELECT, INSERT',         ARRAY['skill_id', 'path_id', 'exam_code', 'title', 'description', 'passing_percentage', 'status', 'youth_safe', 'published_at', 'removed_at', 'updated_at']),
    ('balatalent_skill_verifications',       'SELECT, INSERT',         ARRAY['status', 'revoked_at', 'revoked_by_user_id', 'revoke_reason', 'updated_at']),
    -- BalaTalent.ai Phase 018 verified skill portfolio & public credential verification (balatalentPortfolioMigration.sql, 2 tables).
    ('balatalent_portfolio_projects',        'SELECT, INSERT',         ARRAY['title', 'summary', 'tech_stack', 'repo_url', 'demo_url', 'skill_ids', 'is_featured', 'status', 'removed_at', 'updated_at']),
    ('balatalent_credential_tokens',         'SELECT, INSERT',         ARRAY['label', 'include_projects', 'include_verifications', 'status', 'expires_at', 'revoked_at', 'updated_at']),
    -- BalaTalent.ai Phase 028 learner & institution notifications (balatalentNotificationsMigration.sql, 1 table).
    ('balatalent_notifications',             'SELECT, INSERT',         ARRAY['read_at']),
    -- BalaTalent.ai Phase 031 notification preferences (balatalentNotificationPrefsMigration.sql, 1 table).
    ('balatalent_notification_preferences',  'SELECT, INSERT',         ARRAY['enabled', 'updated_at']),
    -- BalaTalent.ai Phase 036 admin notification broadcast drafts (balatalentNotificationBroadcastsMigration.sql, 1 table).
    ('balatalent_notification_broadcasts',   'SELECT, INSERT',         ARRAY['scope', 'institution_id', 'audience_role', 'category', 'title', 'body', 'target_tab', 'status', 'updated_at']),
    -- BalaTalent.ai Phase 051 structured resume builder & mock interview prep (balatalentResumeInterviewMigration.sql, 2 tables).
    ('balatalent_resumes',                   'SELECT, INSERT',         ARRAY['full_name_display', 'target_role', 'location_label', 'summary', 'education_json', 'experience_json', 'links_json', 'updated_at']),
    ('balatalent_interview_sessions',        'SELECT, INSERT',         ARRAY['status', 'rubric_scores_json', 'overall_score_pct', 'self_reflection', 'completed_at', 'removed_at', 'updated_at']),
    -- BalaTalent.ai Phase 054 placement-cell drives & interview slot scheduling (balatalentPlacementDrivesMigration.sql, 2 tables).
    ('balatalent_placement_drives',          'SELECT, INSERT',         ARRAY['status', 'published_at', 'updated_at']),
    ('balatalent_interview_slots',           'SELECT, INSERT',         ARRAY['status', 'booked_by_user_id', 'booked_age_band_snapshot', 'booked_at', 'cancelled_at', 'updated_at']),
    -- BalaTalent.ai Phase 5 learner tasks checklist (balatalentLearnerTasksMigration.sql, 1 table).
    ('balatalent_learner_tasks',             'SELECT, INSERT',         ARRAY['title', 'target_tab', 'completed', 'completed_at', 'due_date', 'position', 'removed_at', 'updated_at']),
    -- BalaTalent.ai Career Intelligence Phase 03 (8 additive zero-DELETE tables).
    ('balatalent_candidate_onboarding',      'SELECT, INSERT',         ARRAY['full_name', 'current_city', 'candidate_category', 'education_level', 'degree_or_qualification', 'college_or_university', 'specialization', 'graduation_year', 'employment_status', 'experience_level', 'preferred_career_domain', 'languages', 'career_objectives', 'opportunity_types', 'preferred_industries', 'preferred_job_roles', 'preferred_locations', 'work_modes', 'expected_salary_min', 'expected_salary_max', 'expected_stipend_min', 'expected_stipend_max', 'salary_currency', 'availability', 'preferred_internship_duration', 'willing_to_relocate', 'work_schedule', 'current_step', 'completed_at', 'removed_at', 'updated_at']),
    ('balatalent_resume_files',              'SELECT, INSERT',         ARRAY['is_active', 'parse_status', 'extracted_json', 'parse_error', 'parsed_at', 'removed_at', 'updated_at']),
    ('balatalent_candidate_skills',          'SELECT, INSERT',         ARRAY['skill_id', 'skill_name', 'category', 'source_kind', 'proficiency', 'years_experience', 'verification_id', 'resume_file_id', 'removed_at', 'updated_at']),
    ('balatalent_career_role_recommendations', 'SELECT, INSERT',       ARRAY['role_title', 'rationale', 'matched_skills', 'missing_skills', 'confidence_score', 'candidate_decision', 'custom_title', 'removed_at', 'updated_at']),
    ('balatalent_external_opportunities',    'SELECT, INSERT',         ARRAY['canonical_url', 'title', 'company_name', 'location', 'work_mode', 'opportunity_type', 'salary_min', 'salary_max', 'salary_currency', 'salary_label', 'required_skills', 'description_excerpt', 'posted_at', 'expires_at', 'last_synced_at', 'is_active', 'source_id', 'source_type', 'source_url', 'application_url', 'qualification', 'experience_level', 'stipend_label', 'internship_duration', 'eligibility', 'ai_classified_at', 'duplicate_of_id', 'raw_metadata_json', 'removed_at', 'updated_at']),
    ('balatalent_opportunity_bookmarks',     'SELECT, INSERT',         ARRAY['stage', 'notes', 'applied_at', 'removed_at', 'updated_at']),
    ('balatalent_provider_sync_runs',        'SELECT, INSERT',         ARRAY['status', 'fetched_count', 'upserted_count', 'expired_count', 'duplicate_count', 'retry_count', 'duration_ms', 'error_message', 'completed_at']),
    ('balatalent_recruiter_profiles',        'SELECT, INSERT',         ARRAY['company_name', 'company_domain', 'company_website', 'industry', 'headquarters_city', 'verification_status', 'verified_by_user_id', 'verified_at', 'allowed_posting_quota', 'removed_at', 'updated_at']),
    -- BalaTalent.ai Hybrid Job & Internship Search Engine (balatalentSearchEngineMigration.sql, 3 tables; zero-DELETE).
    ('balatalent_opportunity_sources',       'SELECT, INSERT',         ARRAY['name', 'domain', 'source_type', 'provider_key', 'permission_status', 'licensing_conditions', 'robots_policy', 'allow_playwright', 'sync_frequency_minutes', 'rate_limit_rpm', 'last_successful_fetch_at', 'last_attempt_at', 'health_status', 'consecutive_failures', 'last_error_message', 'config_json', 'enabled', 'removed_at', 'updated_at']),
    ('balatalent_discovery_jobs',            'SELECT, INSERT',         ARRAY['status', 'attempts', 'max_attempts', 'next_run_at', 'locked_by', 'locked_at', 'started_at', 'completed_at', 'duration_ms', 'last_error', 'updated_at']),
    ('balatalent_ai_usage_ledger',           'SELECT, INSERT',         NULL),
    -- Enterprise White-Label LMS Student Portal (whiteLabelLmsMigration.sql, 16 tables; zero-DELETE least privilege).
    ('lms_institution_branding',             'SELECT, INSERT',         ARRAY['slug', 'institute_name', 'short_name', 'tagline', 'logo_url', 'favicon_url', 'building_image_url', 'login_background_url', 'primary_color', 'navy_color', 'secondary_color', 'accent_color', 'background_color', 'support_email', 'support_phone', 'website_url', 'social_links_json', 'student_id_prefix', 'student_id_format', 'footer_text', 'privacy_policy_url', 'terms_url', 'custom_domain', 'certificate_template_json', 'report_card_template_json', 'rewards_enabled', 'referral_credit_inr', 'coupon_threshold_credits', 'coupon_value_inr', 'rewards_terms_text', 'default_language', 'is_active', 'updated_by', 'updated_at']),
    ('lms_portal_banners',                   'SELECT, INSERT',         ARRAY['title', 'subtitle', 'highlights_json', 'cta_label', 'cta_destination', 'desktop_image_url', 'mobile_image_url', 'display_priority', 'starts_at', 'ends_at', 'is_active', 'impressions_count', 'clicks_count', 'removed_at', 'updated_by', 'updated_at']),
    ('lms_syllabuses',                       'SELECT, INSERT',         ARRAY['exam_or_class', 'subject', 'title', 'academic_session', 'exam_pattern', 'marking_scheme', 'pdf_url', 'version', 'is_published', 'published_at', 'removed_at', 'updated_by', 'updated_at']),
    ('lms_syllabus_topics',                  'SELECT, INSERT',         ARRAY['unit_name', 'chapter_name', 'topic_title', 'description', 'sort_order', 'weightage_marks', 'removed_at', 'updated_at']),
    ('lms_syllabus_topic_progress',          'SELECT, INSERT',         ARRAY['completed', 'completed_at', 'updated_at']),
    ('lms_certificate_templates',            'SELECT, INSERT',         ARRAY['name', 'certificate_type', 'layout_json', 'signatory_name', 'signatory_title', 'signature_url', 'is_default', 'is_active', 'removed_at', 'updated_at']),
    ('lms_certificates',                     'SELECT, INSERT',         ARRAY['status', 'revoked_at', 'revoke_reason', 'metadata_json', 'updated_at']),
    ('lms_notification_reads',               'SELECT, INSERT',         ARRAY['read_at']),
    ('lms_live_class_reminders',             'SELECT, INSERT',         ARRAY['is_enabled', 'updated_at']),
    ('lms_learning_activity',                'SELECT, INSERT',         ARRAY['minutes_spent', 'lessons_completed', 'tests_completed', 'mcq_answered', 'updated_at']),
    ('lms_referral_codes',                   'SELECT, INSERT',         ARRAY['is_active']),
    ('lms_referrals',                        'SELECT, INSERT',         ARRAY['status', 'credit_amount_inr', 'rejection_reason', 'verified_at', 'credited_at', 'updated_at']),
    ('lms_reward_wallets',                   'SELECT, INSERT',         ARRAY['available_credits', 'pending_credits', 'redeemed_credits', 'updated_at']),
    ('lms_reward_transactions',              'SELECT, INSERT',         NULL),
    ('lms_coupons',                          'SELECT, INSERT',         ARRAY['status', 'used_at', 'updated_at']),
    ('lms_coupon_redemptions',               'SELECT, INSERT',         NULL),
    -- Legacy Render tables absent from current source. Preserve them without granting the app access.
    ('answer_key_objection_windows',        '',                       NULL),
    ('answer_key_objections',               '',                       NULL),
    ('auth_tokens',                         '',                       NULL),
    ('institute_domains',                   '',                       NULL),
    ('uploaded_files',                      '',                       NULL)
  ) AS m(tbl, privileges, update_columns) LOOP
    IF r.tbl = ANY (manifested) THEN
      RAISE EXCEPTION 'grant manifest lists % twice', r.tbl;
    END IF;
    manifested := manifested || r.tbl::text;
    IF r.tbl = ANY (legacy_optional) AND to_regclass(format('public.%I', r.tbl)) IS NULL THEN
      CONTINUE;
    END IF;
    tbls := tbls || r.tbl::text;
    privs := privs || r.privileges::text;
    colsets := colsets || coalesce(array_to_string(r.update_columns::text[], ','), '');
  END LOOP;

  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO missing
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
     AND NOT c.relispartition
     AND c.relname <> ALL (tbls);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'tables without an entry in the grant manifest: %', missing;
  END IF;
  SELECT string_agg(t, ', ' ORDER BY t) INTO stale
    FROM unnest(tbls) AS t
   WHERE to_regclass(format('public.%I', t)) IS NULL;
  IF stale IS NOT NULL THEN
    RAISE EXCEPTION 'grant manifest lists tables that do not exist: %', stale;
  END IF;
  -- Sequence manifest: currently empty (all keys are text). A new sequence must be listed here
  -- with an explicit USAGE grant before this migration will pass.
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO missing
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'S'
     AND c.relname <> ALL (ARRAY[]::text[]);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'sequences without an entry in the sequence manifest: %', missing;
  END IF;

  -- Lock-only column grants require the immutability triggers (OD-P3): fail closed if either is
  -- missing or disabled, so the UPDATE privilege that enables row locking can never update a row.
  SELECT string_agg(t.name, ', ' ORDER BY t.name) INTO missing
    FROM (VALUES ('institution_documents_immutable'), ('institution_documents_no_truncate')) AS t(name)
   WHERE NOT EXISTS (
     SELECT 1 FROM pg_trigger g
      WHERE g.tgrelid = 'public.institution_documents'::regclass AND g.tgname = t.name
        AND g.tgenabled IN ('O', 'A')
        AND g.tgfoid = to_regprocedure('public.reject_institution_document_mutation()'));
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'institution_documents lock-only UPDATE grant requires enabled immutability triggers; missing or disabled: %', missing;
  END IF;

  -- Schema access: only the owner creates objects; named roles may resolve names.
  REVOKE ALL ON SCHEMA public FROM PUBLIC;
  GRANT USAGE ON SCHEMA public TO eltnoy_app, eltnoy_audit_verifier;
  REVOKE CREATE ON SCHEMA public FROM eltnoy_app, eltnoy_audit_writer, eltnoy_audit_reader, eltnoy_audit_verifier;

  -- Trigger functions are owner-only. Enrollment confirmation is the sole application-callable
  -- function; it enforces the lock order and is the only path that can set confirmed_at.
  REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public
    FROM PUBLIC, eltnoy_app, eltnoy_audit_writer, eltnoy_audit_reader, eltnoy_audit_verifier;
  GRANT EXECUTE ON FUNCTION public.confirm_admin_mfa_enrolment_factor(text, text, text, text, bigint)
    TO eltnoy_app;
  GRANT EXECUTE ON FUNCTION public.reset_candidate_password_hash(text, text)
    TO eltnoy_app;
  GRANT EXECUTE ON FUNCTION public.reset_organization_password_hash(text, text)
    TO eltnoy_app;
  ALTER DEFAULT PRIVILEGES FOR ROLE eltnoy_owner IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
  ALTER DEFAULT PRIVILEGES FOR ROLE eltnoy_owner IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;
  ALTER DEFAULT PRIVILEGES FOR ROLE eltnoy_owner IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;

  -- Tables: start from nothing for every non-owner role, then grant the manifest exactly.
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, eltnoy_app, eltnoy_audit_writer, eltnoy_audit_reader, eltnoy_audit_verifier;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, eltnoy_app, eltnoy_audit_writer, eltnoy_audit_reader, eltnoy_audit_verifier;
  FOR i IN 1 .. array_length(tbls, 1) LOOP
    IF privs[i] = '' THEN
      IF colsets[i] <> '' THEN
        RAISE EXCEPTION 'manifest for % has update columns but no table privileges', tbls[i];
      END IF;
      CONTINUE;
    END IF;
    IF privs[i] !~ '^(SELECT|INSERT|UPDATE|DELETE)(, (SELECT|INSERT|UPDATE|DELETE))*$' THEN
      RAISE EXCEPTION 'manifest privileges for % must be drawn from SELECT, INSERT, UPDATE (DELETE only on student_registration_claims): %', tbls[i], privs[i];
    END IF;
    IF privs[i] ~ 'DELETE' AND tbls[i] NOT IN ('student_registration_claims', 'mcq_studio_question_folders', 'mcq_studio_bank_questions', 'mcq_studio_pdf_mart', 'mcq_studio_mart_folders', 'mcq_studio_mart_folder_tests', 'mcq_recording_batches') THEN
      RAISE EXCEPTION 'DELETE may be granted only on approved tables, not on %', tbls[i];
    END IF;
    EXECUTE format('GRANT %s ON TABLE public.%I TO eltnoy_app', privs[i], tbls[i]);
    IF colsets[i] <> '' THEN
      IF position('UPDATE' IN privs[i]) > 0 THEN
        RAISE EXCEPTION 'manifest for % grants table-wide UPDATE and column UPDATE; choose one', tbls[i];
      END IF;
      cols := NULL;
      FOREACH col IN ARRAY string_to_array(colsets[i], ',') LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = format('public.%I', tbls[i])::regclass
                        AND attname = col AND attnum > 0 AND NOT attisdropped) THEN
          RAISE EXCEPTION 'manifest column %.% does not exist', tbls[i], col;
        END IF;
        cols := concat_ws(', ', cols, quote_ident(col));
      END LOOP;
      EXECUTE format('GRANT UPDATE (%s) ON TABLE public.%I TO eltnoy_app', cols, tbls[i]);
    END IF;
  END LOOP;
END
$grants$;
