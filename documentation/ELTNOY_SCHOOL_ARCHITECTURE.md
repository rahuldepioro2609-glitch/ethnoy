# ELTNOY School — Architecture, Security & Rollout Guide

## 1. Phase 0 Repository Audit Summary

ELTNOY School is implemented directly inside the existing **ELTNOY.com** Express + PostgreSQL + React/Expo monorepo (no duplicate backend or disconnected database).

| Capability | Pre-V2 Status | Current Status | Primary Source Paths |
|---|---|---|---|
| Public website, Super Admin, surface isolation | IMPLEMENTED | PRESERVED | `server/index.ts`, `server/surface.ts`, `src/` |
| School Mobile Auth & Bearer Sessions | IMPLEMENTED | EXTENDED | `server/schoolMobileApp.ts`, `server/schoolMobileAppMigration.sql` |
| Multi-Organisation Discovery & Context Switching | NOT IMPLEMENTED | IMPLEMENTED | `server/schoolDomainV2.ts` (`/organizations`, `/organizations/switch`) |
| Normalized Formal-School Schema (Years, Classes, Subjects, Enrollments, Timetable, Lessons, Submissions, Test Attempts, Audit) | NOT IMPLEMENTED | IMPLEMENTED | `server/schoolDomainV2Migration.sql`, `server/migrate.ts`, `server/databaseGrantsMigration.sql` |
| Parent-Child Verification & Multi-Child Authorization | PARTIALLY IMPLEMENTED | IMPLEMENTED | `server/schoolDomainV2.ts` (`school_parent_links`, `resolveAuthorizedStudentId`) |
| Homework Submissions & Teacher Feedback | NOT IMPLEMENTED | IMPLEMENTED | `server/schoolDomainV2.ts`, `school-mobile-app/src/screens/HomeworkScreen.tsx` |
| Secure Server-Scored Online Tests | PARTIALLY IMPLEMENTED (client-only) | IMPLEMENTED (server-scored) | `server/schoolDomainV2.ts`, `school-mobile-app/src/components/TestRunnerModal.tsx` |
| Weekly Timetable & Recorded Lesson Player | NOT IMPLEMENTED | IMPLEMENTED | `school-mobile-app/src/screens/TimetableScreen.tsx`, `school-mobile-app/src/components/LessonPlayerModal.tsx` |
| Fee Ledger & Receipts | IMPLEMENTED | PRESERVED & PARENT-SCOPED | `server/schoolMobileApp.ts`, `school-mobile-app/src/screens/FeesScreen.tsx` |
| External Object Storage / Push Notifications / Native WebRTC | NOT IMPLEMENTED | SAFE BOUNDARY ONLY | Documented in Section 5 below |

---

## 2. Database Schema & Safe Migration Order

- Existing applied migrations (`server/schoolMobileAppMigration.sql`, etc.) were **never edited**.
- New additive, idempotent migration: `server/schoolDomainV2Migration.sql`, registered in `server/migrate.ts` immediately before `server/databaseGrantsMigration.sql`.
- 11 normalized tables scoped by `institute_id` with foreign keys, uniqueness constraints, check constraints, and indexes:
  1. `school_academic_years`
  2. `school_class_sections`
  3. `school_subjects`
  4. `school_enrollments`
  5. `school_parent_links` (`pending` / `approved` / `revoked`)
  6. `school_timetable_entries`
  7. `school_lessons`
  8. `school_lesson_progress`
  9. `school_homework_submissions`
  10. `school_test_attempts`
  11. `school_audit_events` (append-only; `NULL` UPDATE column list in `databaseGrantsMigration.sql`)

---

## 3. RBAC & Tenant Isolation Contract

Every `/api/mobile/v1/school/*` route requires a verified Bearer session (`requireSchoolMobileAuth`) and derives `instituteId`, `accountId`, and `role` strictly from the server-side session record:

- **Student**: Self-scoped progress, submissions, attendance, report cards, and test attempts. Requesting another student's ID returns `403`.
- **Parent**: Strictly limited to explicitly `approved` children in `school_parent_links` (or legacy `linked_student_account_id`). Requesting an unlinked or revoked student ID returns `403`. Parent self-requests to link a child start as `pending` until approved by a `school_admin`.
- **Teacher**: Can manage timetable entries, lessons, attendance, homework, homework reviews, and report cards within their active `instituteId`. Cross-school student IDs return `404`.
- **School Admin**: Can manage academic years, class sections, subjects, enrollments, school accounts, fees, notices, and parent-link approvals/revocations within their own `instituteId`. Platform Super Admin routes remain completely isolated on the admin surface.
- **Organisation Switching**: `POST /api/mobile/v1/school/organizations/switch` verifies active membership in the target school on the server before minting a new session token and writing a `school_audit_events` entry.

---

## 4. Running Locally & Applying Migrations

1. Apply database migrations against PostgreSQL:
   ```bash
   npm run db:migrate
   ```
2. Verify backend compilation and tests:
   ```bash
   npm run lint
   NODE_ENV=test node --import tsx --test server/schoolDomain.test.ts server/surface.test.ts
   ```
3. Run the ELTNOY School mobile/web client:
   ```bash
   cd school-mobile-app
   npx tsc --noEmit
   npx expo start
   ```

---

## 5. External Provider Boundaries (Configuration Required)

No external provider is faked. To enable production integrations, configure the following environment variables (never commit values to source):

- **Core API & Database**: `DATABASE_URL`, `POSTGRES_APP_ROLE` (or existing ELTNOY DB env vars), `EXPO_PUBLIC_ELTNOY_API_BASE_URL` (in `school-mobile-app/.env`).
- **Online Fee Payments (Razorpay)**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_ALLOWED_SLUGS`, `VITE_RAZORPAY_KEY_ID` (already wired on the web/server payment boundary; mobile currently records verified fee ledger entries and receipts without storing card details).
- **Direct Media / PDF File Uploads**: Lesson videos, PDF study notes, and homework attachments currently store validated `http(s)://` URLs. To enable direct device binary uploads, configure an S3/R2/GCS bucket + signed-URL endpoint (e.g., `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`).
- **Live Class Video Streaming**: Live classes link out to school-configured Zoom, YouTube Live, or OBS playback URLs (`zoomJoinUrl` / `youtubeLiveUrl` / `obsPlaybackUrl`). Native embedded WebRTC requires a dedicated media provider (e.g., LiveKit / Agora / Daily).
- **Mobile Push Notifications**: Expo Push / FCM / APNs delivery is not yet configured; notices are currently served in-app via `/api/mobile/v1/school/notices`.
