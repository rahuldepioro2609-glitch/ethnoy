# ELTNOY NGO Portal — Phase 1 Verification & Blocker Resolution Report

**Generated:** 2026-12-08  
**Branch:** `vps-deploy`  
**Scope:** Phase 1 backend verification, TypeScript error resolution, registry/snapshot updates, database grants audit, and test failure classification.  
**Production Safety:** No production deployment, no production database migrations executed, no production records modified, no wallet/UPI/5% fee logic modified, no security tests weakened or deleted, and no Phase 2 frontend work started.

---

## 1. Executive Verification Summary

| Command | Exit Code | Result | Details |
| :--- | :---: | :--- | :--- |
| `npm run lint` (`tsc --noEmit`) | `0` | **PASSED** | Zero TypeScript errors (all 7 pre-existing/Phase-1 TS errors resolved cleanly). |
| `npm run build` (`vite build`) | `0` | **PASSED** | `1932` modules transformed in `437ms`; production client bundle built cleanly. |
| `node --import tsx --test server/ngoPortal.test.ts` | `0` | **PASSED** | `5/5` passed, `0` failed, `0` skipped. |
| `node --import tsx --test server/migrate.test.ts` | `0` | **PASSED** | `23/23` passed, `0` failed, `0` skipped. |
| `node --import tsx --test server/surfaceWiring.test.ts` | `0` | **PASSED** | `7/7` passed, `0` failed, `0` skipped. |
| `npm test` (full suite) | `1` | **PARTIAL** | `1578` total: `1414` passed (+4 vs baseline), `104` failed (`84` sandbox loopback `EPERM` + `20` non-EPERM), `60` skipped, `0` cancelled. **Zero Phase 1 regressions.** |

**Local Toolchain Used:** `/opt/homebrew/opt/node@22/bin/node` (`v22.23.5`) & `npm` (`10.9.9`) with `/tmp/eltnoy-bin` local symlinks (`tsc`, `vite`, `tsx`), avoiding the broken Homebrew Node 26 `libsimdjson.37.dylib` linkage without altering `package.json` or `package-lock.json`.

---

## 2. Task 1 — Registry & Snapshot Tests

| Test | Original Failure | Root Cause | Resolution | Final Status |
| :--- | :--- | :--- | :--- | :--- |
| `server/databaseGrants.test.ts` (#499) | `tables.size` `141 !== 121` | Outdated hardcoded table-count snapshot after earlier additive migrations + 9 Phase 1 `ngo_*`/`*_profiles` tables. | Verified all 141 tables exist in SQL migrations and manifest with least-privilege grants; updated expected count in `server/databaseGrants.test.ts:119` to `141`. | **PASSED** |
| `server/migrate.test.ts` (#840 & #860) | Missing 5 additive migrations (`clientFeaturesMigration.sql`, `websiteBuilderMigration.sql`, `registrationReviewMigration.sql`, `examWizardPaymentConfigMigration.sql`, `ngoPortalMigration.sql`) before `databaseGrantsMigration.sql`. | Outdated `MIGRATION_FILES` snapshot and ordering assertion (`subscriptionMigration.sql` vs `databaseGrantsMigration.sql - 1`). | Verified all 5 migrations are additive, idempotent, and ordered before `databaseGrantsMigration.sql`; updated `server/migrate.test.ts` lines 65–70 and 273–284. | **PASSED (`23/23`)** |
| `server/surfaceWiring.test.ts` (#1268) | Mounted router count `21 !== 17` | Outdated router count snapshot after earlier routers + Phase 1 `createNgoPortalRouter()`. | Verified all 21 mounted Express routers in `server/index.ts`; updated `server/surfaceWiring.test.ts:86` to `21`. | **PASSED (`7/7`)** |
| `server/adminAuthorization.test.ts` (#1) | 46 routes reported missing from Platform Admin `MATRIX`. | Mixed: **35 pre-existing `/api/admin/*` routes** (coupons, payment-settings, registrations, subscriptions, website-builder, websites) + **11 Phase 1 Institute-Admin routes** (`/api/ngo/admin/*`, guarded by `requireAuth` + `requireRoles('center')`) caught by `isAdminPath()`'s substring check `path.includes('/admin/')`. | **Not weakened.** Platform Admin `MATRIX` expects `center` to receive `403`, whereas `/api/ngo/admin/*` are tenant-scoped Institute (`center`) endpoints by Phase 1 contract. Documented below for explicit architectural decision (either add to `DOCUMENTED_NON_ADMIN_ROUTES` with policy `'center'` or namespace under `/api/ngo/institute/*`). | **Documented (Pre-existing + Naming Collision)** |

---

## 3. Task 2 — Database Grants Security Audit

| Test | Failure Detail | Classification | Findings |
| :--- | :--- | :--- | :--- |
| `server/databaseGrants.test.ts` (#507) | `exams: protected columns must never be updatable` | **Pre-existing** | Caused by pre-existing `INSERT INTO exams ... ON CONFLICT DO UPDATE` in `server/instituteWorkspaceAdmin.ts:294` and the existing `exams` column manifest in `server/databaseGrantsMigration.sql`. Untouched by Phase 1. |
| `server/databaseGrants.test.ts` (#511) | `auth.ts: UPDATE auth_sessions.expires_at not granted` | **Pre-existing** | Caused by pre-existing sliding 15-minute session refresh in `server/auth.ts:323` while `PROTECTED_COLUMNS.auth_sessions` in `databaseGrants.test.ts` forbids `UPDATE` on `expires_at`. Untouched by Phase 1. |

**Phase 1 Least-Privilege Verification:**
- All 9 new Phase 1 tables (`ngo_user_documents`, `student_profiles`, `volunteer_profiles`, `ngo_memberships`, `ngo_program_applications`, `ngo_contact_enquiries`, `ngo_volunteer_assignments`, `ngo_certificates`, `ngo_notifications`) are registered in `server/databaseGrantsMigration.sql` with exact column-scoped `SELECT`/`INSERT`/`UPDATE` grants.
- Zero `DELETE`, `TRUNCATE`, or broad table-level `UPDATE` permissions were added.
- Zero missing-grant or protected-column violations exist for any Phase 1 table.

---

## 4. Task 3 — TypeScript Error Resolution (7/7 Fixed)

All 7 `tsc --noEmit` errors were resolved without `any`, unsafe assertions, or disabled compiler checks:

1. **`server/audit.ts`**:
   - Added missing `'institution.changes_requested'` contract (`category: 'institution'`, `resourceType: 'institution'`, `fields: { affected_count: 'integer' }`) used by `server/registrationReview.ts`.
   - Added structural `AuditPool` interface (`connect(): Promise<QueryClient & { release(): void }>`) for `recordRefusedAuditEvent`.
2. **`server/instituteSubscription.ts` (line 1925)**:
   - Removed unsafe `as Parameters<typeof recordRefusedAuditEvent>[0]` cast now that `AuditPool` structurally accepts `SubDbPool`.
3. **`src/components/workspace/CreateExamWizard.tsx` (line 230)**:
   - Removed redundant `targetStep !== 'preview'` check inside a branch already narrowed to `targetStep !== 'preview'`.
4. **`src/components/workspace/examWizard/StepPreview.tsx` (lines 102 & 168)**:
   - Replaced nonexistent `item.amount` with typed `item.amountPaise`.
5. **`src/components/workspace/examWizard/examWizard.test.tsx` (line 78)**:
   - Passed required `done={new Set()} dirtySteps={new Set()}` props to `<StepPreview>`.
6. **`src/components/workspace/website/MyWebsiteSection.tsx` (line 186)**:
   - Replaced nonexistent `meta.tagline` with typed `meta.summary`.

---

## 5. Task 4 — Classification of All Remaining Failures

### A. Non-EPERM Failures (`20` total — down from `24` baseline)

| # | Test File & Failure | Classification | Notes |
| :---: | :--- | :--- | :--- |
| 1 | `server/adminAuthorization.test.ts` (#1) — 46 routes missing from `MATRIX` | **Pre-existing (35 routes) + Outdated/Naming Collision (11 `/api/ngo/admin/*` routes)** | 35 pre-existing `/api/admin/*` routes + 11 Phase 1 `center`-role `/api/ngo/admin/*` routes matched by `.includes('/admin/')`. |
| 2 | `server/databaseGrants.test.ts` (#507) — `exams` protected columns | **Pre-existing failure** | Pre-existing `instituteWorkspaceAdmin.ts:294` D-02 upsert. |
| 3 | `server/databaseGrants.test.ts` (#511) — `auth_sessions.expires_at` | **Pre-existing failure** | Pre-existing `auth.ts:323` sliding session refresh. |
| 4 | `server/instituteWorkspace.test.ts` (#691) — training session tenant isolation | **Pre-existing failure** | Unrelated to Phase 1. |
| 5–8 | `server/instituteWorkspace.test.ts` (#727, #728, #730, #736) — A-11 write route list & exam wizard create/edit | **Pre-existing failure** | Unrelated to Phase 1 (exam wizard payment config additions). |
| 9 | `server/instituteWorkspaceAdmin.test.ts` (#770) — Super Admin audit event check | **Pre-existing failure** | Unrelated to Phase 1. |
| 10–11 | `server/institutionSubmission.test.ts` (#795, #802) — capability access & registration cycle | **Pre-existing failure** | Unrelated to Phase 1. |
| 12 | `src/components/workspace/examWizard/examWizard.test.tsx` (#1317) — expects `/Payment collection is not available on ELTNOY/` | **Outdated test expectation (Pre-existing)** | TypeScript crash fixed; remaining assertion predates UPI payment collection in the exam wizard. |
| 13–15 | `src/components/workspace/profile/profile.test.tsx` (#1322, #1323, #1324) — `window is not defined` & `/login/candidate` link | **Pre-existing failure** | Unrelated SSR/frontend tests. |
| 16–17 | `src/utils/examWizard.test.ts` (#1415, #1416) — wizard step validation | **Pre-existing failure** | Unrelated to Phase 1. |
| 18 | `src/utils/instituteDashboardTranslations.test.ts` (#1444) — missing translation `"Website Publish Request"` | **Pre-existing failure** | Unrelated to Phase 1. |
| 19–20 | `src/utils/portalHint.test.ts` (#1520, #1521) — portal hint cookie lifetime & format | **Pre-existing failure** | Unrelated to Phase 1. |

**Phase 1 Regressions:** `0`.

### B. Task 5 — Network / Loopback TCP Failures (`84` total)

- **Count:** `84` tests fail with `listen EPERM: operation not permitted 127.0.0.1`.
- **Classification:** **Environment-related failure** (local sandbox blocks binding local TCP listeners on `127.0.0.1` when network access is disabled).
- **Affected Suites:** Pre-existing HTTP integration tests that spin up an ephemeral `http.createServer` on `127.0.0.1` (e.g., auth, MFA, institute profile, document submission, and surface HTTP integration tests).
- **Recommended Local Verification Command (outside sandbox):**
  ```bash
  export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
  npm test
  ```

---

## 6. Security Regression Verification

- **Tenant Isolation:** All `/api/ngo/admin/*` queries filter strictly by `institute_id = req.user.id`; all `/api/ngo/student/*` and `/api/ngo/volunteer/*` queries filter strictly by `user_id = req.user.id` / `volunteer_user_id = req.volunteer.id`.
- **Role Isolation:** `server/ngoPortal.test.ts` verifies that `volunteer` sessions are rejected from `candidate`, `center`, and `official` portal surfaces, and that `candidate` sessions are rejected by `createVolunteerAuthGuard`.
- **Audit Integrity:** All 6 Phase 1 NGO admin actions are registered in `server/audit.ts` with PII-free metadata contracts and written atomically inside DB transactions.
- **Payment Safety:** `ngo_program_applications` enforces `fee_paise = 0` for `scholarship`, `free_education`, and `job`; existing wallet, UPI QR, and 5% fee logic are completely untouched.
- **Private Storage:** Student/volunteer document uploads reuse `server/institutionDocuments.ts` with UUID keys, magic-byte validation, and authenticated owner-only streaming.

---

## 7. Files Created or Modified in Phase 1 + Verification

- **Created:** `server/ngoPortalMigration.sql`, `server/ngoPortal.ts`, `server/ngoPortal.test.ts`, `docs/ngo-phase1-preflight.md`, `docs/ngo-phase1-rollback.md`, `docs/ngo-phase1-completion-report.md`, `docs/ngo-phase1-verification-report.md`
- **Modified (Phase 1 Core):** `server/migrate.ts`, `server/databaseGrantsMigration.sql`, `server/audit.ts`, `server/surface.ts`, `server/index.ts`
- **Modified (Verification & Blocker Resolution):** `server/databaseGrants.test.ts`, `server/migrate.test.ts`, `server/surfaceWiring.test.ts`, `server/instituteSubscription.ts`, `src/components/workspace/CreateExamWizard.tsx`, `src/components/workspace/examWizard/StepPreview.tsx`, `src/components/workspace/examWizard/examWizard.test.tsx`, `src/components/workspace/website/MyWebsiteSection.tsx`
