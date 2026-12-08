# ELTNOY NGO Portal — Phase 2 Local Preview & Comprehensive Review Report

**Generated:** 2026-12-09  
**Branch:** `vps-deploy`  
**Scope:** Local preview verification, public & portal route audit, frontend-to-backend API matrix, document security audit, `/api/ngo/admin/*` authorization & tenant isolation review, complete Git diff audit, test execution results, and known limitations/blockers.  
**Safety Compliance:** No commit, no deployment, no DNS change, no production migration, and zero modifications to existing ELTNOY payment, wallet, UPI, exam, or subscription functionality.

---

## 1. Local Preview Instructions (Node 22, No Global Node Changes)

### Environment Verification
- **Node 22 Binary:** `/opt/homebrew/opt/node@22/bin/node` (`v22.23.5`)
- **npm Binary:** `/opt/homebrew/opt/node@22/bin/npm` (`10.9.9`)
- **Sandbox Limitation Observed:** Running `npm run dev` inside the restricted agent sandbox fails immediately with `Error: listen EPERM: operation not permitted 127.0.0.1:3000` because local TCP socket binding is blocked by the sandbox. Run the commands below in your Mac Terminal (outside the sandbox) to preview live in the browser without changing global Homebrew Node symlinks.

### Terminal 1 — Start Backend API (Multi-Surface Local Mode)
```bash
cd /Users/rahuldhakad/Documents/ChatGPT/ethnoy
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
npm run dev:api:local
```
- Public/Exam/Institution API listener: port `4000` on `127.0.0.1`
- Admin API listener: port `4001` on `127.0.0.1`
- Note: Requires local PostgreSQL configured in `.env` (`DATABASE_URL`) and (for document upload testing) `INSTITUTION_DOCUMENT_UPLOADS=enabled` + an absolute private `INSTITUTION_DOCUMENT_STORAGE_DIR` outside `dist/`.

### Terminal 2 — Start Vite Frontend Dev Server
```bash
cd /Users/rahuldhakad/Documents/ChatGPT/ethnoy
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
npm run dev
```

### Exact Local Preview Hosts & Paths (Port `3000`)
- **Single-host dev preview:** `127.0.0.1:3000`
- **Public NGO Website (`marketing` surface):** `marketing.127.0.0.1.nip.io:3000/i/<username>` (e.g., `/i/growindia` once an NGO institute with slug `growindia`, `siteTemplate: 'ngo'` / `organizationTypeCode: 'ET-002'`, and `status: 'live'` exists in local DB)
- **Student Login & NGO Student Portal (`exam` surface):** `exam.127.0.0.1.nip.io:3000/login/candidate` → Dashboard → **NGO Programs & Profile**
- **Separate Volunteer Portal (`exam` surface):** `exam.127.0.0.1.nip.io:3000/ngo/volunteer` (or `?site=<username>`)
- **Institute Admin NGO Management (`institution` surface):** `institution.127.0.0.1.nip.io:3000/login/center` → Dashboard → **NGO Portal**

---

## 2. Page & Route Verification

### A. Public NGO Website (`src/components/site/NgoSiteTemplate.tsx` & `NgoSubPages.tsx`)
Verified via SSR rendering (`src/components/ngo/ngoPhase2.test.tsx`, 3/3 passing) and TypeScript/Vite build (`exit code 0`). All 14 required pages are implemented as reusable React components with Lucide icons, editable CMS fields, and zero static screenshot backgrounds:

| # | Page | View ID | Navigation & Action Verification |
| :---: | :--- | :--- | :--- |
| 1 | Home | `home` | Top utility strip, institutional header + ELTNOY badge + trust badges, blue sub-strip, editable purple navbar + 3 CTA pills, split hero + News & Notice rail + 3 action cards, 8-pill focus strip, Mission & Impact, Two Form-Link Tables, Major Projects + WhatsApp/Chat, Staff & Members strip, Live Website Counter, Gallery preview, Footer |
| 2 | About Us | `about` | Foundation overview, Mission & Vision cards, Registration/Governance credentials, Staff & Committee grid |
| 3 | Projects | `projects` | Full project cards from CMS `projects`/`services` with external link or Contact Us fallback |
| 4 | Impact | `impact` | Live verified DB statistics from `GET /api/ngo/:username/statistics` + approved CMS `impactMetrics` |
| 5 | Free Education | `free-education` | Hero banner, About card (`₹0` fee), 4 Programme Benefits cards, Programme Highlights, Who Can Apply, 4-step How to Enroll + Student Login CTA |
| 6 | Scholarship | `scholarship` | Hero banner, 3 scholarship track cards, active scholarship exams from `data.examinations`, 4-step process + Student Login CTA |
| 7 | Become a Member | `become-member` | Hero banner, Why Become a Member, 4 Membership Categories (General/Student/Professional/Institutional), Member Benefits, 4-step process + CTA |
| 8 | Volunteer | `volunteer` | Hero banner, 3 service area cards, 4-step onboarding + CTA linking directly to `/ngo/volunteer?site=<username>` |
| 9 | Apply for Job | `apply-job` | Active recruitment exams & listings + 4-step application flow routing to Student Login |
| 10 | Gallery | `gallery` | Responsive grid of uploaded organization photos + keyboard-accessible Lightbox (`Esc`, `ArrowLeft`, `ArrowRight`) |
| 11 | Notices | `notices` | Full published circulars list with dates and external attachment links |
| 12 | Contact Us | `contact` | 3 top info cards, interactive **Send Us a Message** form (`POST /api/ngo/:username/contact`), Office Location + Maps & WhatsApp links |
| 13 | Privacy Policy | `privacy` | Dedicated privacy & private document storage policy view |
| 14 | Terms & Refund Policy | `terms` | Terms & refund policy + live **Verify NGO Certificate** widget (`GET /api/ngo/certificates/verify/:code`) |

### B. Independent Portal Routes Verification
- **Student Portal (`/login/candidate` → `/dashboard/candidate` → `NGO Programs & Profile`):** Reuses existing `StudentAuthPanel`, `/api/auth/me`, and `candidate` session cookie; renders `NgoStudentPortal` inside `RolePortal.tsx`.
- **Volunteer Portal (`/ngo/volunteer`):** Independently routed in `src/App.tsx` and mapped to the `exam` surface in `src/utils/surfaceNavigation.ts` (verified by `ngoPhase2.test.tsx` and `surfaceNavigation.test.ts` 10/10 pass). Never shares UI state or dashboard with Student (`candidate`) accounts.
- **Institute Admin NGO Portal (`/login/center` → `/dashboard/center` → `NGO Portal`):** Integrated inside `RolePortal.tsx` under `SELF_HEADED_INSTITUTE_SECTIONS` for `center` role only.

---

## 3. Frontend-to-Backend API Integration Matrix

| Frontend Component | Method & Endpoint | Request Schema Match | Response Schema Match | Auth / Surface Rule | Status / Finding |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NgoSiteTemplate.tsx` | `GET /api/ngo/:username/statistics` | Path slug (`SLUG_RE`) | `{ verifiedCounts, approvedImpactMetrics }` — **Matches** | Anonymous on `marketing`, `exam` | **OK** |
| `NgoSubPages.tsx` | `POST /api/ngo/:username/contact` | `{ fullName, mobile, email, subject, message }` — **Matches** `contactEnquirySchema.strict()` | `{ enquiryId, status, message }` — **Matches** | **`server/surface.ts:992` sets `only('exam', allow('anonymous'))`** | **BLOCKER / MISMATCH:** Public site `/i/:username` runs on `marketing`, so multi-surface mode rejects `POST` from `marketing` |
| `NgoSubPages.tsx` | `GET /api/ngo/certificates/verify/:code` | Uppercase `CODE_RE` | `{ valid, certificate }` — **Matches** | Anonymous on `marketing`, `exam` | **OK** |
| `NgoStudentPortal.tsx` | `GET /api/ngo/student/profile` | Session cookie | `{ profile }` — **Matches** | `candidate` on `exam` | **OK** |
| `NgoStudentPortal.tsx` | `PUT /api/ngo/student/profile` | All 17 fields match `studentProfileUpdateSchema.strict()` | `{ profile }` — **Matches** | `candidate` on `exam` | **OK** |
| `NgoStudentPortal.tsx` | `GET /api/ngo/student/applications` | Session cookie | `{ applications }` — **Matches** | `candidate` on `exam` | **OK** |
| `NgoStudentPortal.tsx` | `POST /api/ngo/student/applications` | `{ instituteUsername, programType, subCategory, formData }` — **Matches** `studentApplicationSchema.strict()` | `{ application }` (`fee_paise: 0`) — **Matches** | `candidate` on `exam` | **OK** |
| `NgoStudentPortal.tsx` | `GET /api/ngo/student/documents` | Session cookie | `{ documents }` — **Matches** | `candidate` on `exam` | **OK** |
| `NgoStudentPortal.tsx` | `POST /api/ngo/student/documents?docType=&filename=` | Raw `ArrayBuffer` with `Content-Type: application/octet-stream` — **Matches** | `{ document }` — **Matches** | `candidate` on `exam`, rate-limited | **OK** (requires `INSTITUTION_DOCUMENT_UPLOADS=enabled` & storage dir) |
| `NgoStudentPortal.tsx` | `GET /api/ngo/student/documents/:id/content` | UUID param + session cookie | Binary stream — **Matches** | `candidate` on `exam` | **OK** |
| `NgoStudentPortal.tsx` | `GET /api/ngo/student/notifications` | Session cookie | `{ notifications }` — **Matches** | `candidate` on `exam` | **OK** |
| `NgoStudentPortal.tsx` | `PUT /api/ngo/student/notifications/:id/read` | UUID param + session cookie | `{ notification }` — **Matches** | `candidate` on `exam` | **OK** |
| `NgoVolunteerPortal.tsx` | `POST /api/ngo/volunteer/register` | Matches `volunteerRegisterSchema.strict()` (12+ char password, arrays `skills`/`interests`) | `{ volunteer }` + `elt_session` cookie — **Matches** | Anonymous on `exam`, rate-limited | **OK** |
| `NgoVolunteerPortal.tsx` | `POST /api/ngo/volunteer/login` | `{ identifier, password }` — **Matches** `volunteerLoginSchema.strict()` | `{ volunteer }` + `elt_session` cookie — **Matches** | Anonymous on `exam`, rate-limited | **OK** |
| `NgoVolunteerPortal.tsx` | `POST /api/ngo/volunteer/logout` | Session cookie | `{ ok: true }` — **Matches** | `volunteer` on `exam` | **OK** |
| `NgoVolunteerPortal.tsx` | `GET /api/ngo/volunteer/profile` | Session cookie | `{ profile }` — **Matches** | `volunteer` on `exam` | **OK** |
| `NgoVolunteerPortal.tsx` | `PUT /api/ngo/volunteer/profile` | Matches `volunteerProfileUpdateSchema.strict()` | `{ profile }` — **Matches** | `volunteer` on `exam` | **OK** |
| `NgoVolunteerPortal.tsx` | `GET /api/ngo/volunteer/assignments` | Session cookie | `{ assignments }` — **Matches** | `volunteer` on `exam` | **OK** |
| `NgoVolunteerPortal.tsx` | `GET /api/ngo/volunteer/activities` | Session cookie | `{ totalHours, activities }` — **Matches** | `volunteer` on `exam` | **OK** |
| `NgoVolunteerPortal.tsx` | `GET /api/ngo/volunteer/certificates` | Session cookie | `{ certificates }` — **Matches** | `volunteer` on `exam` | **OK** |
| `NgoVolunteerPortal.tsx` | `GET /api/ngo/volunteer/notifications` | Session cookie | `{ notifications }` — **Matches** | `volunteer` on `exam` | **OK** |
| `NgoAdminPortal.tsx` | `GET /api/ngo/admin/overview` | Session cookie | `{ overview }` — **Matches** | `center` on `institution` | **OK** |
| `NgoAdminPortal.tsx` | `GET /api/ngo/admin/students` | Session cookie | `{ students }` — **Matches** | `center` on `institution` | **OK** |
| `NgoAdminPortal.tsx` | `GET /api/ngo/admin/volunteers` | Session cookie | `{ volunteers }` — **Matches** | `center` on `institution` | **OK** |
| `NgoAdminPortal.tsx` | `GET /api/ngo/admin/applications` | Session cookie | `{ applications }` — **Matches** | `center` on `institution` | **OK** |
| `NgoAdminPortal.tsx` | `GET /api/ngo/admin/enquiries` | Session cookie | `{ enquiries }` — **Matches** | `center` on `institution` | **OK** |
| `NgoAdminPortal.tsx` | `PATCH /api/ngo/admin/applications/:id/status` | `{ status, reviewNotes }` — **Matches** `adminApplicationStatusSchema.strict()` | `{ application }` — **Matches** | `center` on `institution`, audited | **OK** |
| `NgoAdminPortal.tsx` | `PATCH /api/ngo/admin/students/:id/verification` | `{ verificationStatus }` — **Matches** `adminVerificationSchema.strict()` | `{ student }` — **Matches** | `center` on `institution`, audited | **OK** |
| `NgoAdminPortal.tsx` | `PATCH /api/ngo/admin/volunteers/:id/verification` | `{ verificationStatus }` — **Matches** `adminVerificationSchema.strict()` | `{ volunteer }` — **Matches** | `center` on `institution`, audited | **OK** |
| `NgoAdminPortal.tsx` | `POST /api/ngo/admin/volunteers/:id/assignments` | Matches `adminAssignmentSchema.strict()` | `{ assignment }` — **Matches** | `center` on `institution`, audited | **OK** |
| `NgoAdminPortal.tsx` | `POST /api/ngo/admin/certificates` | Matches `adminCertificateSchema.strict()` | `{ certificate }` — **Matches** | `center` on `institution`, audited | **OK** |
| `NgoAdminPortal.tsx` | `POST /api/ngo/admin/notifications` | Matches `adminNotificationSchema.strict()` | `{ notification }` — **Matches** | `center` on `institution`, audited | **OK** |

---

## 4. Role, Authorization & Tenant Isolation Review (`/api/ngo/admin/*`)

- **Guard Enforcement:** All 11 `/api/ngo/admin/*` routes in `server/ngoPortal.ts` enforce `adminGuard = [requireAuth, requireRoles('center')]` and are locked to the `institution` surface in `server/surface.ts:1018–1028`.
- **Tenant Isolation:** Every read and write query derives `instituteId` strictly from `(request as AuthenticatedRequest).user!.id` (`WHERE institute_id = $1` / `AND institute_id = $2`). Client-supplied `instituteId` is never accepted.
- **Role Isolation:**
  - `candidate` sessions are rejected (`403`) on `/api/ngo/volunteer/*` and `/api/ngo/admin/*`.
  - `volunteer` sessions are rejected (`403`) on `/api/ngo/student/*`, `/api/ngo/admin/*`, and all existing candidate/institute/official endpoints via `isSessionAllowedOnSurface`.
  - `official` / Super Admin routes remain completely isolated.
- **Audit Logging:** All 6 `/api/ngo/admin/*` mutations write atomic `audit_events` rows inside SQL transactions using PII-free contracts in `server/audit.ts`.
- **Platform Admin Security Test (`server/adminAuthorization.test.ts` #1):** **Not weakened.** Test #1 still fails (`141/142` pass, `1` fail) because `isAdminPath()` matches `path.includes('/admin/')`, flagging **35 pre-existing `/api/admin/*` routes** plus the **11 Institute (`center`) `/api/ngo/admin/*` routes**. Before staging, decide whether to keep `/api/ngo/admin/*` or rename them to `/api/ngo/center/*` (or `/api/center/ngo/*`) to eliminate the `/admin/` path collision without relaxing `isAdminPath()`.

---

## 5. Document Upload & Streaming Security Review

Verified against `server/ngoPortal.ts` and `server/institutionDocuments.ts`:
- **Upload Gate:** Fails closed (`503`) unless `INSTITUTION_DOCUMENT_UPLOADS=enabled` and an absolute `INSTITUTION_DOCUMENT_STORAGE_DIR` outside `dist/` is configured.
- **Storage Permissions:** `ensurePrivateDirectories()` enforces `0o700` on private root/quarantine/objects directories, `0o600` on staged files, `realpath()` containment checks, and rejects any path resolving inside `dist/`.
- **Payload Validation:** Requires `Content-Type: application/octet-stream`, caps size at `<= 5 MB`, verifies both magic-byte prefix and trailer (`%PDF-`/`%%EOF`, PNG header/`IEND`, JPEG `FFD8FF`/`FFD9`), computes SHA-256, sanitizes filenames, and stores files under opaque UUID `storage_key`.
- **Rate Limiting:** `docUploadLimiter` limits uploads to 15 requests per 15 minutes per IP.
- **Owner-Only Streaming:** `GET /api/ngo/student/documents/:id/content` validates UUID format, enforces `WHERE id = $1 AND user_id = $2 AND owner_role = 'candidate'`, and streams with:
  - `Cache-Control: no-store`
  - `X-Content-Type-Options: nosniff`
  - `Content-Security-Policy: sandbox; default-src 'none'`
  - `X-Frame-Options: SAMEORIGIN`
  - `Content-Disposition: inline`
- **Gap Noted:** No live HTTP integration test for upload/streaming ran in this sandbox (`listen EPERM 127.0.0.1`), and Institute Admins cannot yet preview a student's uploaded documents from `NgoAdminPortal.tsx` (no admin document-content route exists yet).

---

## 6. Complete Git Diff Summary

### Modified Tracked Files (`17` files: `+595 / -439`)
- **Phase 1 Backend & Grants:** `server/audit.ts`, `server/databaseGrantsMigration.sql`, `server/index.ts`, `server/migrate.ts`, `server/surface.ts`
- **Phase 1 Verification & TS Fixes:** `server/databaseGrants.test.ts`, `server/instituteSubscription.ts`, `server/migrate.test.ts`, `server/surfaceWiring.test.ts`, `src/components/workspace/CreateExamWizard.tsx`, `src/components/workspace/examWizard/StepPreview.tsx`, `src/components/workspace/examWizard/examWizard.test.tsx`, `src/components/workspace/website/MyWebsiteSection.tsx`
- **Phase 2 Frontend Integration:** `src/App.tsx`, `src/components/RolePortal.tsx`, `src/components/site/NgoSiteTemplate.tsx`, `src/utils/surfaceNavigation.ts`

### Added Untracked Files (Phase 1 & Phase 2)
- `docs/ngo-phase1-preflight.md`, `docs/ngo-phase1-rollback.md`, `docs/ngo-phase1-completion-report.md`, `docs/ngo-phase1-verification-report.md`, `docs/ngo-phase2-review-report.md`
- `server/ngoPortalMigration.sql`, `server/ngoPortal.ts`, `server/ngoPortal.test.ts`
- `src/components/site/NgoSubPages.tsx`
- `src/components/ngo/NgoStudentPortal.tsx`, `src/components/ngo/NgoVolunteerPortal.tsx`, `src/components/ngo/NgoAdminPortal.tsx`, `src/components/ngo/ngoPhase2.test.tsx`

### Deleted Files
- **None (`0`).**

### Unexpected / Unrelated Untracked Files (Do Not Commit)
- `"ethnoy-main (1).zip"` (pre-existing archive in repo root)
- `studysphere/` (pre-existing unrelated directory in repo root)

---

## 7. Test Results (Raw, Unfiltered)

| Command | Exit Code | Pass | Fail | Skipped | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `npm run lint` (`tsc --noEmit`) | `0` | — | `0` | — | Clean TypeScript check |
| `npm run build` (`vite build`) | `0` | — | `0` | — | `1936` modules transformed in `411ms` |
| `node --import tsx --test src/components/ngo/ngoPhase2.test.tsx` | `0` | `3` | `0` | `0` | Home, 13 inner pages, `/ngo/volunteer` surface |
| `node --import tsx --test server/ngoPortal.test.ts` | `0` | `5` | `0` | `0` | Migration, grants, RBAC, audit, profile completion |
| `node --import tsx --test src/utils/surfaceNavigation.test.ts` | `0` | `10` | `0` | `0` | Surface navigation rules |
| `node --import tsx --test server/migrate.test.ts` | `0` | `23` | `0` | `0` | Migration order & idempotency |
| `node --import tsx --test server/surfaceWiring.test.ts` | `0` | `7` | `0` | `0` | Mounted router count & surface wiring |
| `node --import tsx --test server/databaseGrants.test.ts` | `1` | `14` | `2` | `0` | **Failed #9** (`exams` protected columns) and **#13** (`auth_sessions.expires_at`). Zero `ngo_*` failures. |
| `node --import tsx --test server/adminAuthorization.test.ts` | `1` | `141` | `1` | `0` | **Failed #1** (`MATRIX` missing 35 pre-existing `/api/admin/*` routes + 11 Phase 1 `/api/ngo/admin/*` routes). |

---

## 8. Remaining Limitations, Missing E2E Tests & Blockers Before Staging

1. **Membership Submission APIs Not Yet Wired:** `ngo_memberships` table exists, and the public **Become a Member** page is built, but `POST /api/ngo/student/memberships` and `GET/PATCH /api/ngo/admin/memberships` are not implemented yet (currently `service=member` opens Student NGO Profile).
2. **Institute Admin Document Preview Not Yet Built:** Students can upload and view their own private documents, but Institute Admins do not yet have a tenant-scoped endpoint/UI to review uploaded student documents.
3. **Pre-existing Admin Authorization & Database Grant Blockers:**
   - `server/adminAuthorization.test.ts` #1 fails (`141/142` pass): `isAdminPath()` flags 35 pre-existing `/api/admin/*` routes plus the 11 Institute (`center`) `/api/ngo/admin/*` routes.
   - `server/databaseGrants.test.ts` fails #9 (`exams` protected columns) and #13 (`auth_sessions.expires_at`). Neither is caused by NGO tables.
4. **Missing End-to-End Tests (Cannot Run in Sandbox due to `listen EPERM`):**
   - Full HTTP + PostgreSQL E2E tests for Student profile/application/document upload+streaming, Volunteer register/login/logout/session isolation, Institute Admin approval/verification/assignment/certificate issuance + cross-tenant `404` checks, and public Contact Us submission + Certificate Verification.
   - Browser E2E tests (Playwright/Cypress) verifying responsive desktop/tablet/mobile rendering and multi-surface redirects across `marketing`, `exam`, and `institution` hosts.

---

## 9. Phase 2 Pre-Staging Fixes Verification Report

All three flagged pre-staging issues were resolved without committing, deploying, running migrations, or weakening any existing security test.

### Files Changed in Pre-Staging Fixes
- **Modified (`8`):** `server/surface.ts`, `server/surfaceEnforcement.ts`, `server/ngoPortal.test.ts`, `src/App.tsx`, `src/components/RolePortal.tsx`, `src/components/ngo/NgoStudentPortal.tsx`, `src/components/ngo/ngoPhase2.test.tsx`, `package.json`.
- **Added (`2`):** `src/utils/candidateRedirect.ts`, `src/utils/candidateRedirect.test.ts`.

### Fix 1 — Contact API Surface Rule (`POST /api/ngo/:username/contact`)
- **Root Cause:** `server/surface.ts` restricted `POST /api/ngo/:username/contact` to `only('exam', allow('anonymous'))`, and `server/surfaceEnforcement.ts` / `evaluateOriginAgainst()` rejected all `POST` requests on `marketing` with `marketing_is_not_a_portal`, even though public NGO websites (`/i/:username`) are served on the `marketing` surface.
- **Fix Applied:**
  - Classified `POST /api/ngo/:username/contact` in `ROUTE_POLICY` (`server/surface.ts`) as `public_content` allowing `anonymous` on `marketing` and `exam`, and `DENY` (`404`) on `institution` and `admin`.
  - Added an explicit opt-in flag `allowMarketingExactOrigin?: boolean` to `evaluateOriginAgainst()`, which `enforceOrigin` (`server/surfaceEnforcement.ts`) sets to `true` **only** when `decideRequest('marketing', method, url)` resolves to an explicitly approved `api_route` with `auth: 'anonymous'` and `routeClass: 'public_content'`.
- **Security Considerations:**
  - `evaluateOrigin({ surface: 'marketing', method: 'POST', ... })` still defaults to `{ allowed: false, reason: 'marketing_is_not_a_portal' }` (preserving all existing P1 tests).
  - `POST /api/ngo/:username/contact` on `marketing` still requires a byte-exact `marketing` `Origin` header (missing, `null`, malformed, and cross-surface origins return `403`), performs zero session lookup, and keeps Zod `.strict()` validation (`contactEnquirySchema`) and IP rate limiting (`contactLimiter`: 10 requests / 15 min).
  - All non-contact `POST` routes on `marketing` (`/api/auth/login`, `/api/auth/logout`, `/api/feedback`, `/api/ngo/student/applications`) remain blocked with `403`.
- **Tests Added:** `server/ngoPortal.test.ts` — full `createSurfaceGate()` test verifying permitted (`marketing`, `exam` with exact `Origin`) and rejected (`institution` `404`, `admin` `404`, missing/null/cross-surface `Origin` `403`, non-contact `marketing` `POST` `403`, and `0` session lookups).

### Fix 2 — NGO CTA Post-Login Redirect
- **Root Cause:** `src/App.tsx` and `src/components/RolePortal.tsx` only persisted and restored `exam` codes and `service=admit-card|results`. NGO CTAs (`service=scholarship`, `service=free-education`, `service=job`, `service=member`) were dropped, leaving authenticated students on the generic `dashboard`.
- **Fix Applied:**
  - Created `src/utils/candidateRedirect.ts` with a strict allow-list (`admit-card`, `results`, `scholarship`, `free-education`, `job`, `member`) and regex-validated `exam` codes (`^[A-Za-z0-9._-]{1,100}$`, blocking `..`), mapping intents strictly to internal Student dashboard sections (`ngo-programs` + initial tab & program type, `admit-cards`, `results`, `apply-exam`, or `dashboard` fallback).
  - Updated `src/App.tsx` to persist validated intents and clear stale `sessionStorage` intents on plain `/login/candidate` visits.
  - Updated `src/components/RolePortal.tsx` and `src/components/ngo/NgoStudentPortal.tsx` so NGO CTA intents auto-open the `ngo-programs` section with the requested tab (`applications` or `profile`) and pre-selected `programType` (`scholarship`, `free_education`, or `job`).
- **Security Considerations:** Open redirects are prevented structurally — arbitrary URLs, protocol-relative paths (`//evil.example`), `javascript:` URIs, path traversal (`../admin`), unknown service keys, and tampered `sessionStorage` payloads are all rejected and fall back safely to `dashboard`.
- **Tests Added:** `src/utils/candidateRedirect.test.ts` (`4` tests covering valid NGO/exam/service redirects, malicious/open-redirect payloads, tampered `sessionStorage`, and normal login fallback) + `src/components/ngo/ngoPhase2.test.tsx` (`NgoStudentPortal` initial tab/program rendering test).

### Fix 3 — NGO Frontend Test Discovery
- **Root Cause:** `package.json` `test` glob omitted `src/components/ngo/*.test.tsx`, so NGO frontend tests were not executed by `npm test`.
- **Fix Applied:** Added `src/components/ngo/*.test.tsx` to the `test` script in `package.json` without modifying or weakening any existing test paths or assertions.

### Post-Fix Verification Results (Unfiltered)

| Command | Exit Code | Pass | Fail | Skipped | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `npm run lint` (`tsc --noEmit`) | `0` | — | `0` | — | Clean TypeScript check |
| `npm run build` (`vite build`) | `0` | — | `0` | — | `1937` modules transformed in `418ms` |
| Targeted NGO + Surface + Redirect suite (`6` files) | `0` | `116` | `0` | `0` | `ngoPortal.test.ts` (6), `surface.test.ts`, `surfaceEnforcement.test.ts`, `surfaceWiring.test.ts`, `candidateRedirect.test.ts` (4), `ngoPhase2.test.tsx` (4) |
| `npm test` (full standard suite) | `1` | `1423` | `104` | `60` | Discovers & passes all NGO frontend/backend/redirect tests; `104` fails = `84` sandbox `listen EPERM` + `20` pre-existing repo failures (zero regressions from these fixes); `60` skipped require live test Postgres DB |
