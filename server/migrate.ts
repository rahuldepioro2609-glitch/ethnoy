import { readFile, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/**
 * Migration files, in the only supported order. schema.sql creates the core
 * tables; Milestone 1 depends on users; Milestone 2 depends on users and on
 * Milestone 1's institution_documents. Every file must be safe to re-run.
 *
 * institutionDocumentsImmutabilityMigration.sql (OD-P3) makes institution_documents
 * rows immutable with always-reject triggers; it depends on Milestone 1 and must
 * run before the grants migration, which checks that those triggers are enabled.
 *
 * authVerificationMigration.sql (AUTH-1) adds the verification tables (contacts, OTP
 * challenges, session verification evidence, institute verification, Google identities,
 * OAuth state and an append-only audit). It is additive and re-runnable, depends only on
 * schema.sql's users and auth_sessions, and must run before the grants migration, whose
 * manifest lists its seven tables.
 *
 * studentEmailVerificationMigration.sql adds the Student email-capture challenge purpose to the
 * AUTH-1 purpose constraint. It is additive and re-runnable, and must run before the grants migration.
 *
 * studentRegistrationClaimsMigration.sql (AUTH C1) adds temporary Student registration
 * claims and the nullable verification_challenges.registration_claim_id. It depends on
 * authVerificationMigration.sql (verification_challenges, auth_verification_events), is
 * additive and re-runnable, and must run before the grants migration, whose manifest
 * lists student_registration_claims.
 *
 * The Platform Staff and Organization Staff migrations depend on users and are additive.
 * They run after authentication/MFA schema and before the grants migration, whose manifest
 * lists every created table and the exact application-role privileges. Organization Staff
 * also reads AUTH-1 verification state at runtime, so authVerificationMigration.sql stays earlier.
 *
 * databaseGrantsMigration.sql must stay last: it grants the application role
 * exactly the privileges listed in its manifest for every table the earlier
 * files create. Until server/databaseRoleBootstrap.sql has provisioned the
 * eltnoy_* roles it changes nothing (it only raises a NOTICE); afterwards it
 * must run as eltnoy_owner (via eltnoy_migrator) and fails closed on unlisted
 * tables or sequences, so a failure rolls back every file in this list.
 */
export const MIGRATION_FILES = [
  'schema.sql',
  'institutionDocumentsMigration.sql',
  'institutionDocumentSubmissionMigration.sql',
  'institutionDocumentsImmutabilityMigration.sql',
  'authVerificationMigration.sql',
  'studentEmailVerificationMigration.sql',
  'studentRegistrationClaimsMigration.sql',
  'adminMfaMigration.sql',
  'platformStaffMigration.sql',
  'organizationStaffMigration.sql',
  // AUTH_MOBILE_VERIFICATION=off: allows the 'email_otp' Student session method (needs file 5).
  'studentEmailOtpMigration.sql',
  // A-11/A-12/A-13: append-only platform audit trail (written by server/audit.ts).
  'auditEventsMigration.sql',
  // Merit List Engine foundation: append-only draft merit-list versions (documentation/MERIT_LIST_GAP_ANALYSIS.md).
  'meritListMigration.sql',
  // Institute Workspace (25 tables); before the grants migration, which must stay last.
  'instituteWorkspaceMigration.sql',
  // Subscription & Payments module (12 tables); before the grants migration, which must stay last.
  'subscriptionMigration.sql',
  // Client Features (single-use form-fee coupons, watermarked PDF receipt metadata, org-type templates, custom domain, white-label branding removal).
  'clientFeaturesMigration.sql',
  'websiteBuilderMigration.sql',
  'registrationReviewMigration.sql',
  'examWizardPaymentConfigMigration.sql',
  'ngoPortalMigration.sql',
  'erpLmsMigration.sql',
  'ngoRevenueAdsMigration.sql',
  'lmsStoragePaymentsMigration.sql',
  'hospitalMigration.sql',
  'schoolMobileAppMigration.sql',
  'schoolDomainV2Migration.sql',
  'demoTrialsMigration.sql',
  'demoAvailabilityMigration.sql',
  'liveMeetSchedulesMigration.sql',
  'orgPasswordResetMigration.sql',
  'platformStaffIdCardsMigration.sql',
  'mcqStudioMigration.sql',
  'mcqRecordingsMigration.sql',
  'mcqStudentPortalMigration.sql',
  // BalaTalent.ai Phase 003 foundation (profiles, consent ledger, Postgres-backed async jobs).
  'balatalentFoundationMigration.sql',
  // BalaTalent.ai Phase 006 learning paths & skill graph foundation (5 tables).
  'balatalentLearningMigration.sql',
  // BalaTalent.ai Phase 009 coding challenge bank & practice submissions (3 tables).
  'balatalentCodingMigration.sql',
  // BalaTalent.ai Phase 012 AI career mentor & study coach foundation (2 tables).
  'balatalentMentorMigration.sql',
  // BalaTalent.ai Phase 014 adult-only (18+) job & placement board foundation (2 tables).
  'balatalentJobsBoardMigration.sql',
  // BalaTalent.ai Phase 016 CBT / MCQ skill assessment bridge foundation (2 tables).
  'balatalentAssessmentBridgeMigration.sql',
  // BalaTalent.ai Phase 018 verified skill portfolio & public credential verification (2 tables).
  'balatalentPortfolioMigration.sql',
  // BalaTalent.ai Phase 028 learner & institution notifications foundation (1 table).
  'balatalentNotificationsMigration.sql',
  // BalaTalent.ai Phase 031 notification preferences (1 table).
  'balatalentNotificationPrefsMigration.sql',
  // BalaTalent.ai Phase 036 admin notification broadcast drafts (1 table).
  'balatalentNotificationBroadcastsMigration.sql',
  // BalaTalent.ai Phase 051 structured resume builder & mock interview prep (2 tables).
  'balatalentResumeInterviewMigration.sql',
  // BalaTalent.ai Phase 054 placement-cell drives & interview slot scheduling (2 tables).
  'balatalentPlacementDrivesMigration.sql',
  // BalaTalent.ai direct Google/Gmail sign-in & sign-up session verification method.
  'balatalentGoogleAuthMigration.sql',
  // BalaTalent.ai Phase 5 DB-backed learner tasks checklist (1 table).
  'balatalentLearnerTasksMigration.sql',
  // BalaTalent.ai Career Intelligence Phase 03 (onboarding, private resume vault, skills, AI roles, opportunities, recruiter).
  'balatalentCareerIntelligenceMigration.sql',
  'balatalentOpportunitiesMigration.sql',
  'balatalentRecruiterMigration.sql',
  // BalaTalent.ai Hybrid Job & Internship Search Engine (Source Registry, Discovery Queue, AI Cost Ledger).
  'balatalentSearchEngineMigration.sql',
  // Enterprise White-Label LMS Student Portal (16 additive soft-delete tables).
  'whiteLabelLmsMigration.sql',
  'databaseGrantsMigration.sql',
] as const;

/** Serializes concurrent `db:migrate` runs against the same database. */
export const MIGRATION_ADVISORY_LOCK_KEY = '7342519086';

export interface MigrationFile {
  name: string;
  sql: string;
}

export interface MigrationClient {
  query(text: string, values?: unknown[]): Promise<unknown>;
}

export async function loadMigrationFiles(): Promise<MigrationFile[]> {
  return Promise.all(MIGRATION_FILES.map(async (name) => ({
    name,
    sql: await readFile(new URL(`./${name}`, import.meta.url), 'utf8'),
  })));
}

/**
 * Applies every migration file on one client inside one transaction. Any
 * failure rolls back all files, so a failed run leaves the database unchanged
 * and can simply be retried.
 */
export async function runMigrations(
  client: MigrationClient,
  migrations: readonly MigrationFile[],
): Promise<void> {
  await client.query('BEGIN');
  let current = 'advisory lock';
  try {
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [MIGRATION_ADVISORY_LOCK_KEY]);
    for (const migration of migrations) {
      current = migration.name;
      await client.query(migration.sql);
    }
    current = 'commit';
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // The original failure is reported below; the caller discards the client.
    }
    const causeMessage = error instanceof Error && error.message ? ` Cause: ${error.message}` : '';
    throw new Error(`Database migration failed at ${current}; all changes were rolled back.${causeMessage}`, { cause: error });
  }
}

async function main(): Promise<void> {
  const migrations = await loadMigrationFiles();
  const { pool } = await import('./db.js');
  try {
    const client = await pool.connect();
    let failed = false;
    try {
      await runMigrations(client, migrations);
      console.log(`Database schema is up to date (${migrations.map(({ name }) => name).join(', ')}).`);
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      client.release(failed);
    }
  } finally {
    await pool.end();
  }
}

async function isDirectRun(): Promise<boolean> {
  if (!process.argv[1]) return false;
  try {
    const [entry, self] = await Promise.all([
      realpath(process.argv[1]),
      realpath(fileURLToPath(import.meta.url)),
    ]);
    return entry === self;
  } catch {
    return false;
  }
}

if (await isDirectRun()) {
  try {
    await main();
  } catch (error) {
    console.error('Database migration failed:', error);
    process.exitCode = 1;
  }
}
