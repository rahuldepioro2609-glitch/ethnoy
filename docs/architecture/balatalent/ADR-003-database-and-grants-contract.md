# ADR-003: PostgreSQL Schema, Least-Privilege Grants & Async Job Contract

- **Status**: Proposed
- **Date**: 2026-12-27
- **Context**: Eltnoy runs PostgreSQL 17 with 33 ordered SQL files in `server/migrate.ts` executed inside a single transaction under `pg_advisory_xact_lock('7342519086')`. `server/databaseGrantsMigration.sql` must remain the final migration; once `eltnoy_*` roles exist, it fails closed on any unlisted table or sequence and denies `DELETE` to `eltnoy_app` on all tables except 6 allowlisted tables. Redis and BullMQ are not installed in the repository or local environment.

## Decision

1. **Table Naming & Migration Ordering**:
   - All new tables and sequences use the `balatalent_` prefix (e.g., `balatalent_profiles`, `balatalent_consent_records`, `balatalent_jobs`).
   - New migrations are added as idempotent SQL files (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`) in `server/migrations/` or `server/balatalent*Migration.sql` and registered in `MIGRATION_FILES` **strictly before** `server/databaseGrantsMigration.sql`.

2. **Fail-Closed Grants & Soft-Delete Rule**:
   - Every phase that introduces a `balatalent_*` table or sequence **must** register explicit `SELECT`, `INSERT`, and column-level `UPDATE` grants for `eltnoy_app` in `server/databaseGrantsMigration.sql` in the same commit/phase.
   - No `balatalent_*` table will be added to the `DELETE` allowlist. All removals use `removed_at TIMESTAMPTZ` soft-delete columns and filtered indexes (`WHERE removed_at IS NULL`).

3. **Postgres-Backed Async Queue First (Deferring Redis)**:
   - Early phases (Phases 003–095) use a PostgreSQL-backed job table (`balatalent_jobs` with `FOR UPDATE SKIP LOCKED`, bounded retries, `locked_until`, and dead-letter status) rather than introducing Redis/BullMQ on the 3.8 GB production VPS.
   - Redis/BullMQ is deferred until throughput or real-time WebSocket pub/sub metrics justify a dedicated service.

4. **Reuse of Existing Eltnoy Tables**:
   - BalaTalent references existing `users(id)`, `institute_erp_lms_records`, `institute_interviews`, `online_exam_attempts`, and `school_enrollments` via foreign keys or stable linking tables rather than duplicating ERP/LMS entities.

## Consequences
- Migrations remain 100% compatible with Eltnoy's least-privilege role enforcement (`eltnoy_owner`, `eltnoy_migrator`, `eltnoy_app`).
- Operational footprint on the existing VPS stays flat during foundation phases.
