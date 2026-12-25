# ELTNOY NGO Portal — Phase 1 Rollback Guide

> **WARNING:** Never execute this rollback automatically or against production without a verified database backup and explicit operator approval.

This document reverses ONLY the additive Phase 1 schema introduced by `server/ngoPortalMigration.sql`. Existing ELTNOY tables (`users`, `auth_sessions`, `exams`, `applications`, `institute_websites`, `institute_wallet_entries`, `audit_events`, etc.) remain untouched.

## 1. Pre-Rollback Verification

1. Confirm you are connected to the intended database (`SELECT current_database(), current_user;`).
2. Verify no active volunteer sessions or live NGO records will be lost without export:
   ```sql
   SELECT count(*) AS volunteers FROM users WHERE role = 'volunteer';
   SELECT count(*) AS ngo_apps FROM ngo_program_applications;
   SELECT count(*) AS ngo_enquiries FROM ngo_contact_enquiries;
   ```
3. Take a full `pg_dump` backup before running any DDL.

## 2. Schema Rollback SQL (Run Inside a Transaction as `eltnoy_owner`)

```sql
BEGIN;

-- 1. Drop Phase 1 NGO tables in reverse dependency order.
DROP TABLE IF EXISTS ngo_notifications;
DROP TABLE IF EXISTS ngo_certificates;
DROP TABLE IF EXISTS ngo_volunteer_assignments;
DROP TABLE IF EXISTS ngo_contact_enquiries;
DROP TABLE IF EXISTS ngo_program_applications;
DROP TABLE IF EXISTS ngo_memberships;
DROP TABLE IF EXISTS volunteer_profiles;
DROP TABLE IF EXISTS student_profiles;
DROP TABLE IF EXISTS ngo_user_documents;

-- 2. Only if zero volunteer rows remain in users, restore original role constraint.
-- (If volunteer users exist, archive/migrate them before running this constraint.)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('candidate', 'center', 'official'));

COMMIT;
```

## 3. Application Code Rollback

1. Revert `server/ngoPortal.ts` mount in `server/index.ts`.
2. Remove the `ngoPortalMigration.sql` entry from `MIGRATION_FILES` in `server/migrate.ts`.
3. Remove the 9 NGO manifest entries from `server/databaseGrantsMigration.sql`.
4. Remove the NGO route entries from `server/surface.ts` and NGO audit contracts from `server/audit.ts`.
5. Re-run `npm run db:migrate` against staging to verify `databaseGrantsMigration.sql` passes with zero stale manifest entries.
