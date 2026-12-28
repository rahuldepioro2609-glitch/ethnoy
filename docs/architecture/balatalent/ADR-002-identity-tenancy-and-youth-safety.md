# ADR-002: Identity Reuse, Multi-Tenancy & Youth-Safety Policy

- **Status**: Proposed
- **Date**: 2026-12-27
- **Context**: Eltnoy already operates core `users` (`role IN ('candidate', 'center', 'official')`, `is_super_admin`) with `elt_session` HTTP-only cookies (15-minute sliding timeout, single active session per user, TOTP MFA for officials, AUTH-1 verification gate for students/institutes), alongside `org_staff_sessions` for delegated institute staff and an append-only `audit_events` ledger. BalaTalent serves both school/minor learners and adult job seekers, plus institutional placement cells.

## Decision

1. **No Parallel Login System**:
   - BalaTalent reuses Eltnoy's core `users` table and `elt_session` cookie for learners/candidates and officials, and `org_staff_sessions` / `centerRbac.ts` for institutional placement staff.
   - BalaTalent-specific attributes live in `balatalent_profiles` keyed by `user_id` (1-to-1) rather than duplicating credentials or session tables.

2. **Strict Separation of Learning vs. Recruitment (Youth-Safety Gate)**:
   - Every `balatalent_profiles` record stores `age_band` (`'unknown' | 'minor_under_18' | 'adult_18_plus'`), `date_of_birth` (optional/verified), `guardian_consent_status` (`'not_required' | 'pending' | 'verified' | 'revoked'`), and `profile_visibility` (default `'private'`).
   - **Learning & Practice** (roadmaps, coding exercises, mock quizzes, skill tracking) is accessible to all authenticated learners, including minors.
   - **Recruitment, Employer Discovery, Public Portfolios & Job Applications** are **blocked at the API layer** (HTTP 403) unless `age_band = 'adult_18_plus'` (or an explicitly approved institutional internship policy with verified guardian consent where legally permitted).
   - Profiles for `minor_under_18` and `unknown` are **locked `private`**; any attempt to flip `profile_visibility` to `public` or `recruiter_visible` fails closed at both Zod validation and service/DB constraint levels.

3. **Multi-Tenant Isolation**:
   - Institutional placement records (`balatalent_placement_*`) are scoped by `institution_id` (matching Eltnoy's institute/center tenant key) and enforced in every SQL `WHERE` clause and RBAC guard.
   - Cross-tenant reads or writes are prohibited and logged.

4. **Mandatory Audit Logging**:
   - All age-band updates, guardian consent state changes, visibility changes, employer/recruiter data access, and placement actions must execute inside `runAuditedTransaction` (`server/audit.ts`) and append to `audit_events`.

## Consequences
- Learners have a single sign-on experience across Eltnoy exams, LMS, and BalaTalent.
- Minor learners are protected by default without blocking their access to educational tools.
