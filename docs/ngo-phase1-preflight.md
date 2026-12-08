# ELTNOY NGO Portal — Phase 1 Preflight Architecture Audit

**Date:** 2026-12-09  
**Scope:** Phase 1 Backend + PostgreSQL Migration + Secure APIs for GROWINDIA × ELTNOY NGO Portal  
**Status:** Preflight audit completed against the live repository prior to schema and route integration.

---

## 1. Existing Database Schema (Verified from `server/schema.sql` & Migrations)

- **Core Accounts & Sessions (`server/schema.sql`)**:
  - `users (id text PK, login_id text UNIQUE, display_name text, role text CHECK (role IN ('candidate', 'center', 'official')), password_hash text, contact_email text, registration_number text, registered_address text, website text, is_super_admin boolean, account_status text CHECK (account_status IN ('pending', 'approved', 'rejected')), created_at timestamptz)`
  - `auth_sessions (token_hash text PK, user_id text FK -> users(id), expires_at timestamptz, created_at timestamptz, revoked_at timestamptz)`
- **Institute Websites & Notices (`server/instituteWorkspaceMigration.sql`, `server/websiteBuilderMigration.sql`)**:
  - `institute_websites` (keyed by `institute_id` FK → `users(id)`, `slug` / `username`, `status`, `organization_type_code`, `template_family`, `publish_status`, `show_sections`, `social_links`, `important_links`)
  - `website_content` (`institute_id` PK/FK → `users(id)`, `draft_json` JSONB, `published_json` JSONB)
  - `institute_website_notices` (`id`, `institute_id`, `title`, `body`, `link_url`, `is_published`, `published_at`, `removed_at`)
  - `institute_website_media` (`id`, `institute_id`, `kind`, `storage_key` UUID, `detected_media_type`, `file_size_bytes`, `content_sha256`, `removed_at`)
  - *Note:* The prompt refers to `institute_sites`; in the actual database, the live tables are `institute_websites` and `website_content`. All Phase 1 queries target the real table names.
- **Finance & Audit (`server/schema.sql`, `server/auditEventsMigration.sql`)**:
  - `institute_wallet_entries` & `institute_withdrawals` — untouched in Phase 1.
  - `audit_events` — append-only platform audit trail written exclusively via `recordAuditEvent(client, ...)` inside the same SQL transaction (`server/audit.ts`).

---

## 2. Existing User Roles, Authentication Flow & Surface Isolation

- **Portal Roles (`server/auth.ts`, `server/surface.ts`)**:
  - `candidate` (Students) — allowed on `exam` surface (`exam.eltnoy.com`).
  - `center` (Institutes / NGOs) — allowed on `institution` surface (`institution.eltnoy.com`).
  - `official` (+ `is_super_admin = true` for Super Admin) — allowed on `admin` surface (`admin.eltnoy.in`).
  - Independent module roles (`platform_staff`, `org_staff`) are handled by module-specific guards while `SURFACE_SESSION_ROLES` stays pinned to `{ marketing: [], exam: ['candidate'], institution: ['center'], admin: ['official'] }` (asserted by `server/surface.test.ts`).
- **Session Implementation (`server/auth.ts`)**:
  - `httpOnly`, `sameSite: 'lax'`, `secure` (in prod) cookie `elt_session` containing a 32-byte random `base64url` token; SHA-256 hash stored in `auth_sessions.token_hash`.
  - 15-minute sliding inactivity timeout (`SESSION_TTL_MS`).
- **Volunteer Role Extension Strategy (Conflict-Free)**:
  - Widen `users_role_check` additively in `ngoPortalMigration.sql` to allow `'volunteer'` alongside `'candidate'`, `'center'`, `'official'`.
  - Reuse `users` and `auth_sessions` directly (zero duplicate user or session tables).
  - Register `'volunteer'` as a dedicated `AuthRequirement` in `server/surface.ts` (mirroring the proven `platform_staff` / `org_staff` pattern) so `SURFACE_SESSION_ROLES` remains untouched and all existing `surface.test.ts` and `auth.test.ts` assertions continue to pass.
  - Enforce strict separation: `requireAuth` + `requireRoles('candidate')` rejects `volunteer` sessions; `requireVolunteerAuth` rejects `candidate`, `center`, and `official` sessions.

---

## 3. File & Document Storage Infrastructure

- `server/institutionDocuments.ts` provides hardened private object storage outside `dist/`:
  - `stageUpload(request, policy)` validates magic bytes (`application/pdf`, `image/jpeg`, `image/png`), enforces max byte limits, computes SHA-256, and writes to `INSTITUTION_DOCUMENT_STORAGE_DIR/quarantine`.
  - `finalizeStagedFile(quarantinePath, storageKey)` atomically moves files to `objects/<uuid>`.
  - `streamStoredObject(response, storageKey, mediaType)` serves private files with `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: sandbox; default-src 'none'`.
- `ngo_user_documents` stores only metadata + UUID `storage_key` (no arbitrary database blobs).

---

## 4. Institute Tenant Isolation Strategy

- Every institute is uniquely identified by `users.id` where `role = 'center'`.
- Public endpoints resolve `institute_id` strictly from `institute_websites.slug` (live sites only) — never trusting client-supplied `institute_id`.
- Admin endpoints (`/api/ngo/admin/*`) resolve `institute_id` strictly from `request.user.id` (`role = 'center'`), scoping every `SELECT`, `INSERT`, `UPDATE`, and `PATCH` with `WHERE institute_id = $1`.
- Student and Volunteer endpoints resolve `user_id` strictly from the authenticated session (`request.user.id`), preventing cross-user profile, application, document, or notification access.

---

## 5. Existing Migration Order & Privilege Strategy

- `server/migrate.ts` applies all SQL files in `MIGRATION_FILES` inside a single PostgreSQL transaction protected by advisory lock `7342519086`.
- `server/databaseGrantsMigration.sql` **must remain last**: it fails closed if any table in `public` is missing from its explicit least-privilege manifest for `eltnoy_app` (`SELECT, INSERT`, column-level `UPDATE` only, zero `DELETE` except `student_registration_claims`).
- `ngoPortalMigration.sql` will be inserted immediately before `databaseGrantsMigration.sql`, and all 9 new tables will be registered with exact column-level `UPDATE` grants in `databaseGrantsMigration.sql`.

---

## 6. Files Requiring Creation / Modification

- **Created**:
  - `docs/ngo-phase1-preflight.md`
  - `docs/ngo-phase1-rollback.md`
  - `docs/ngo-phase1-completion-report.md`
  - `server/ngoPortalMigration.sql`
  - `server/ngoPortal.ts`
  - `server/ngoPortal.test.ts`
- **Modified (Additive Only)**:
  - `server/migrate.ts` (register `ngoPortalMigration.sql` before `databaseGrantsMigration.sql`)
  - `server/databaseGrantsMigration.sql` (add least-privilege manifest rows for the 9 new tables)
  - `server/audit.ts` (add NGO audit contracts to `AUDIT_CONTRACTS`)
  - `server/surface.ts` (register NGO routes in `ROUTE_POLICY` and add `'volunteer'` to `AuthRequirement`)
  - `server/index.ts` (mount `createNgoPortalRouter()`)

---

## 7. Potential Conflicts & Mitigations

1. **Marketing Surface Read-Only Policy (`marketing_is_not_a_portal`)**: `server/surface.ts` enforces that `marketing` (`eltnoy.com`) accepts GET/HEAD only, while state-changing `POST` requests run on `exam`, `institution`, or `admin`. Therefore, `GET /api/ngo/:username/*` and `GET /api/ngo/certificates/verify/:code` are served on `marketing` (and `exam`), while `POST /api/ngo/:username/contact` is served on `exam` with rate limiting and exact-origin enforcement (preserving `surface.test.ts` 100%).
2. **`users.role` CHECK Constraint**: `schema.sql` originally defines `CHECK (role IN ('candidate', 'center', 'official'))`. `ngoPortalMigration.sql` safely replaces this check constraint idempotently to include `'volunteer'`.
3. **Payment & Wallet Safety**: Zero changes to UPI QR, 5% platform fee, `institute_wallet_entries`, or `subscription_*` tables. Scholarship, Free Education, and Volunteer registration default to `fee_paise = 0` with no automatic billing.

---

## 8. Rollback Strategy

See `docs/ngo-phase1-rollback.md` for the exact, non-automated rollback SQL and steps to remove the 9 additive NGO tables and restore the original `users_role_check` constraint safely if ever required.
