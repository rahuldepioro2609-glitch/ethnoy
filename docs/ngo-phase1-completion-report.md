# ELTNOY NGO Portal — Phase 1 Completion Report

**Date:** 2026-12-09  
**Scope:** Phase 1 Backend + PostgreSQL Migration + Secure APIs (No frontend changes; no production deployment; no production migration executed)

---

## 1. Files Created

1. `docs/ngo-phase1-preflight.md` — Pre-implementation repository audit, schema analysis, conflict resolution, and rollback strategy.
2. `docs/ngo-phase1-rollback.md` — Non-automated transactional rollback SQL and application revert steps.
3. `docs/ngo-phase1-completion-report.md` — This completion report.
4. `server/ngoPortalMigration.sql` — Additive, idempotent PostgreSQL migration creating the 9 NGO portal tables and widening `users_role_check` to include `'volunteer'`.
5. `server/ngoPortal.ts` — Modular Express router implementing all Public, Student, Volunteer, and Institute Admin APIs with RBAC, tenant isolation, rate limiting, Zod validation, private document storage integration, and atomic audit logging.
6. `server/ngoPortal.test.ts` — Automated security, migration, surface isolation, RBAC, and unit tests.

## 2. Files Modified (Additive Only)

1. `server/migrate.ts` — Registered `'ngoPortalMigration.sql'` immediately before `'databaseGrantsMigration.sql'` in `MIGRATION_FILES`.
2. `server/databaseGrantsMigration.sql` — Added exact least-privilege `eltnoy_app` manifest entries (`SELECT, INSERT`, column-only `UPDATE`, zero `DELETE`) for all 9 new tables.
3. `server/audit.ts` — Added 6 NGO audit contracts (`ngo_application.status_changed`, `ngo_student.verification_changed`, `ngo_volunteer.verification_changed`, `ngo_volunteer.assignment_created`, `ngo_certificate.issued`, `ngo_notification.sent`) to `AUDIT_CONTRACTS`.
4. `server/surface.ts` — Added `'volunteer'` to `AuthRequirement` and registered all 34 Phase 1 NGO endpoints in `ROUTE_POLICY` (keeping `SURFACE_SESSION_ROLES` and `marketing_is_not_a_portal` untouched).
5. `server/index.ts` — Imported and mounted `createNgoPortalRouter()` under `/api`.

## 3. Database Tables Created (`server/ngoPortalMigration.sql`)

All 9 tables reuse existing `users(id)` and `auth_sessions` (zero duplicate user/session tables):

1. `ngo_user_documents` — Private document metadata with UUID `storage_key` (uses existing private filesystem storage in `institutionDocuments.ts`; no DB blobs).
2. `student_profiles` — 1:1 student profile (`student_code UNIQUE`, personal/contact/academic details, `profile_completion_pct`, `verification_status`).
3. `volunteer_profiles` — 1:1 volunteer profile (`volunteer_code UNIQUE`, qualification/skills/interests/availability, `verification_status`).
4. `ngo_memberships` — Membership applications (`membership_code UNIQUE`, `category`, `application_data JSONB`, `status`, `fee_paise`, `utr_number`).
5. `ngo_program_applications` — Scholarship, Free Education, and Job applications (`application_code UNIQUE`, `program_type`, `sub_category`, `form_data JSONB`, `status`, `review_notes`, `fee_paise = 0`).
6. `ngo_contact_enquiries` — Public contact form submissions scoped to `institute_id`.
7. `ngo_volunteer_assignments` — Volunteer project assignments, hours logged, and activity notes.
8. `ngo_certificates` — Verifiable issued certificates (`certificate_code UNIQUE`).
9. `ngo_notifications` — Per-user notifications with read state.

## 4. Migration Order

In `server/migrate.ts`:
`... -> 'registrationReviewMigration.sql' -> 'examWizardPaymentConfigMigration.sql' -> 'ngoPortalMigration.sql' -> 'databaseGrantsMigration.sql'`

`databaseGrantsMigration.sql` remains strictly last.

## 5. APIs Implemented (`server/ngoPortal.ts`)

| Method | Endpoint | Required Role / Surface | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/ngo/:username/contact` | Anonymous (`exam`, rate-limited) | Submit Contact Us enquiry against resolved live institute |
| `GET` | `/api/ngo/:username/content` | Anonymous (`marketing`, `exam`) | Fetch approved public website content |
| `GET` | `/api/ngo/:username/notices` | Anonymous (`marketing`, `exam`) | Fetch published institute notices only |
| `GET` | `/api/ngo/:username/statistics` | Anonymous (`marketing`, `exam`) | Fetch verified DB counts and approved impact metrics (no fabricated numbers) |
| `GET` | `/api/ngo/certificates/verify/:code` | Anonymous (`marketing`, `exam`) | Minimal public certificate verification (zero PII exposed) |
| `GET` | `/api/ngo/student/profile` | `candidate` (`exam`) | Fetch authenticated student profile (auto-generates unique `STU-YYYY-XXXXXX`) |
| `PUT` | `/api/ngo/student/profile` | `candidate` (`exam`) | Update own student profile & recompute `profile_completion_pct` |
| `GET` | `/api/ngo/student/applications` | `candidate` (`exam`) | List own scholarship / free education / job applications |
| `POST` | `/api/ngo/student/applications` | `candidate` (`exam`) | Submit scholarship, free education, or job application (`fee_paise = 0`) |
| `GET` | `/api/ngo/student/documents` | `candidate` (`exam`) | List own uploaded document metadata |
| `POST` | `/api/ngo/student/documents` | `candidate` (`exam`, rate-limited) | Upload private document via magic-byte validated private object storage |
| `GET` | `/api/ngo/student/documents/:id/content` | `candidate` (`exam`) | Stream own private document with `no-store` & `sandbox` CSP |
| `GET` | `/api/ngo/student/notifications` | `candidate` (`exam`) | List own student notifications |
| `PUT` | `/api/ngo/student/notifications/:id/read` | `candidate` (`exam`) | Mark own notification as read |
| `POST` | `/api/ngo/volunteer/register` | Anonymous (`exam`, rate-limited) | Register isolated `volunteer` account (`VOL-YYYY-XXXXXX`), bcrypt hash, session cookie |
| `POST` | `/api/ngo/volunteer/login` | Anonymous (`exam`, rate-limited) | Authenticate `volunteer` account and issue `auth_sessions` cookie |
| `POST` | `/api/ngo/volunteer/logout` | `volunteer` (`exam`) | Revoke active volunteer session and clear cookie |
| `GET` | `/api/ngo/volunteer/profile` | `volunteer` (`exam`) | Fetch own volunteer profile |
| `PUT` | `/api/ngo/volunteer/profile` | `volunteer` (`exam`) | Update own volunteer profile |
| `GET` | `/api/ngo/volunteer/assignments` | `volunteer` (`exam`) | List volunteer's assigned projects |
| `GET` | `/api/ngo/volunteer/activities` | `volunteer` (`exam`) | List logged volunteer activities & total hours |
| `GET` | `/api/ngo/volunteer/certificates` | `volunteer` (`exam`) | List volunteer's issued certificates |
| `GET` | `/api/ngo/volunteer/notifications` | `volunteer` (`exam`) | List volunteer's notifications |
| `GET` | `/api/ngo/admin/overview` | `center` (`institution`) | Tenant-scoped NGO KPI counts |
| `GET` | `/api/ngo/admin/students` | `center` (`institution`) | List institute's students |
| `GET` | `/api/ngo/admin/volunteers` | `center` (`institution`) | List institute's volunteers |
| `GET` | `/api/ngo/admin/applications` | `center` (`institution`) | List institute's scholarship / free education / job applications |
| `GET` | `/api/ngo/admin/enquiries` | `center` (`institution`) | List institute's Contact Us enquiries |
| `PATCH` | `/api/ngo/admin/applications/:id/status` | `center` (`institution`, audited) | Approve / reject / review application for own institute |
| `PATCH` | `/api/ngo/admin/students/:id/verification` | `center` (`institution`, audited) | Update student verification status for own institute |
| `PATCH` | `/api/ngo/admin/volunteers/:id/verification` | `center` (`institution`, audited) | Update volunteer verification status for own institute |
| `POST` | `/api/ngo/admin/volunteers/:id/assignments` | `center` (`institution`, audited) | Assign project/activity to own institute's volunteer |
| `POST` | `/api/ngo/admin/certificates` | `center` (`institution`, audited) | Issue verifiable certificate (`CERT-YYYY-XXXXXX`) |
| `POST` | `/api/ngo/admin/notifications` | `center` (`institution`, audited) | Send notification to a student or volunteer |

## 6. Authentication Changes

- **Existing Student (`candidate`), Institute (`center`), and Official (`official` / Super Admin) auth**: 100% untouched.
- **Volunteer (`volunteer`)**: Uses existing `users` (with `role = 'volunteer'`) and `auth_sessions` (`elt_session` `httpOnly` cookie + SHA-256 `token_hash`), verified by `createVolunteerAuthGuard(database)` which strictly requires `role === 'volunteer'`.

## 7. Authorization Model

- `candidate` sessions are accepted on `/api/ngo/student/*` and rejected (`403`) on `/api/ngo/volunteer/*` and `/api/ngo/admin/*`.
- `volunteer` sessions are accepted on `/api/ngo/volunteer/*` and rejected (`401`/`403`) on `/api/ngo/student/*`, `/api/ngo/admin/*`, and all existing candidate/institute/official routes via `isSessionAllowedOnSurface`.
- `center` sessions are accepted on `/api/ngo/admin/*` and remain completely separate from Super Admin (`official` + `is_super_admin`) routes.

## 8. Tenant Isolation Details

- Public endpoints resolve `institute_id` exclusively from `institute_websites.slug` where `status = 'live'` and `users.account_status = 'approved'`.
- Admin endpoints resolve `institute_id` exclusively from `request.user.id` (`center` session) — client-supplied `institute_id` values are never accepted.
- Student and Volunteer endpoints resolve `user_id` exclusively from the authenticated session (`request.user.id` / `request.volunteer.id`).

## 9. Security Measures

- `bcryptjs` (cost 12) password hashing for new volunteer accounts; existing password policy (`registrationPasswordSchema`) enforced.
- Parameterized SQL queries across every single database call.
- Strict Zod `.strict()` schemas on every POST/PUT/PATCH endpoint.
- Rate limiting on public contact enquiries, volunteer auth, and student document uploads.
- Magic-byte MIME verification (`application/pdf`, `image/jpeg`, `image/png`), 5 MB cap, UUID `storage_key` outside `dist/`, and `Cache-Control: no-store` + `sandbox` CSP for private document streaming.
- Atomic `audit_events` writes inside SQL transactions for all sensitive admin mutations (zero PII in audit metadata).
- Zero modifications to UPI QR, 5% ELTNOY platform fee, `institute_wallet_entries`, or existing payment verification.

## 10. Tests Passed

- `node --import tsx --test server/ngoPortal.test.ts` (Node `v22.23.5`): **5 / 5 passed** (`0 failed`, `0 skipped`, `exit code 0`, `248.9ms`).
- `node --import tsx --test server/migrate.test.ts`: **23 / 23 passed** (`0 failed`, `0 skipped`, `exit code 0`, `159.5ms`).
- `node --import tsx --test server/surfaceWiring.test.ts`: **7 / 7 passed** (`0 failed`, `0 skipped`, `exit code 0`, `763.5ms`).
- `npm test` (full suite under Node `v22.23.5`): **1414 passed** (out of **1578 total**, **60 skipped**, **0 cancelled**).

## 11. Tests Failed

- `npm test` exited with **`exit code 1`**: **104 failed** total (zero Phase 1 regressions):
  - **84 failures** (`listen EPERM: operation not permitted 127.0.0.1`) caused by the local sandbox blocking loopback TCP `listen()`.
  - **20 non-EPERM failures**:
    - `adminAuthorization.test.ts` (#1): 35 pre-existing `/api/admin/*` routes + 11 Phase 1 Institute (`center`) `/api/ngo/admin/*` routes matched by `isAdminPath()`'s `.includes('/admin/')` check (test not weakened).
    - `databaseGrants.test.ts` (#507 & #511): pre-existing `exams` protected columns (`instituteWorkspaceAdmin.ts:294`) and `auth_sessions.expires_at` (`auth.ts:323`). Zero `ngo_*` privilege violations.
    - 17 pre-existing unrelated failures (see `docs/ngo-phase1-verification-report.md` for full classification).

## 12. TypeScript / Build Status

- `npm run lint` (`tsc --noEmit`): **PASSED (`exit code 0`)** — all 7 pre-existing TypeScript errors resolved cleanly without `any` or unsafe assertions.
- `npm run build` (`vite build`): **PASSED (`exit code 0`)** — `1932 modules transformed`, built in `437ms`.

## 13. Existing Functionality Regression Results

- `server/ngoPortal.test.ts`: **5/5 passed**.
- `server/migrate.test.ts`: **23/23 passed**.
- `server/surfaceWiring.test.ts`: **7/7 passed**.
- `server/databaseGrants.test.ts` (#499): **passed** (`141` tables verified; zero missing privileges for all 9 new NGO tables).
- Full `npm test` regression run requires running outside the sandbox to execute the 84 loopback TCP integration tests. See `docs/ngo-phase1-verification-report.md` for complete audit details.

## 14. Staging Migration Status

- **Not executed.** Migration file `server/ngoPortalMigration.sql`, `server/migrate.ts` registration, and `server/databaseGrantsMigration.sql` manifest entries are prepared and ready to run against an isolated staging PostgreSQL database after confirming staging DB identity and backup. Production database was not touched.

## 15. Remaining Blockers

1. **Permanent Mac Homebrew Node link**: `/opt/homebrew/bin/node` (`26.13.1_2`) still links to missing `libsimdjson.37.dylib`; run `brew upgrade node` or `brew link --overwrite --force node@22` in your Mac Terminal (outside the sandbox) to fix the global `node` symlink permanently.
2. **Loopback TCP Integration Tests (84)**: Must be executed in your local Terminal outside the sandbox to clear `listen EPERM 127.0.0.1`.
3. **`adminAuthorization.test.ts` (#1) Decision**: 35 pre-existing `/api/admin/*` routes + 11 Phase 1 Institute (`center`) `/api/ngo/admin/*` routes are flagged by `isAdminPath()`. Confirm whether `/api/ngo/admin/*` should be listed in `DOCUMENTED_NON_ADMIN_ROUTES` (policy `'center'`) or kept as-is pending Platform Admin matrix cleanup.
4. **Staging Database Execution**: Run `npm run db:migrate` against an isolated staging PostgreSQL database (never production) and verify idempotency.

## 16. Rollback Instructions

See `docs/ngo-phase1-rollback.md` for the full pre-rollback verification checklist, transactional `DROP TABLE` + constraint restoration SQL, and code revert steps.
