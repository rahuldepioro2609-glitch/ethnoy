# BalaTalent.ai — Deployment Readiness & Local Verification Runbook

- **Date**: 2026-12-28
- **Repository**: `/Users/rahuldhakad/Documents/ChatGPT/ethnoy`
- **Branch**: `vps-deploy`
- **Scope**: Phases 001–022 (modular monolith inside Eltnoy Technology)

## 1. Local Pre-Flight Verification

Run the non-destructive verification pack locally (Node `>= 22.12.0` required per `package.json`):

```bash
bash scripts/verify-balatalent-local.sh
```

To also exercise the 7 BalaTalent migrations and least-privilege `eltnoy_app` grants against a temporary loopback-only PostgreSQL cluster (no Docker, never touches existing port 5432 or `.env`):

```bash
mkdir -p /tmp/bt-grants-scratch
bash scripts/verify-balatalent-local.sh --with-grants-db /tmp/bt-grants-scratch
```

> Note: BalaTalent unit tests are wired via `npm run test:balatalent` (`node --import tsx --test server/balatalent/*.test.ts`) and static contract/grant/accessibility checks via `npm run verify:balatalent` (`python3 scripts/verify-balatalent-integration.py`). Existing `npm run test` remains unchanged for Eltnoy suites.

### Recommended CI Smoke Sequence

```yaml
- run: npm run verify:balatalent
- run: npm run lint
- run: npm run test:balatalent
- run: npm run build
```

## 2. Database Migration & Grants Order (`server/migrate.ts`)

All 7 BalaTalent migrations must execute **before** `databaseGrantsMigration.sql` so `eltnoy_app` receives column-level least-privilege grants across all 19 tables (zero sequences, zero `DELETE` grants):

1. `server/balatalentFoundationMigration.sql` (`balatalent_profiles`, `balatalent_consent_records`, `balatalent_jobs`)
2. `server/balatalentLearningMigration.sql` (5 learning/skill graph tables)
3. `server/balatalentCodingMigration.sql` (3 coding challenge/submission tables)
4. `server/balatalentMentorMigration.sql` (2 AI mentor tables)
5. `server/balatalentJobsBoardMigration.sql` (2 adult-only `18+` job board tables)
6. `server/balatalentAssessmentBridgeMigration.sql` (2 CBT assessment bridge tables)
7. `server/balatalentPortfolioMigration.sql` (2 portfolio & credential token tables)
8. `server/databaseGrantsMigration.sql` (must remain last)

## 3. Four-Surface Routing & SPA Paths (`server/surface.ts`)

| Path | Allowed Surface(s) | Required Role / Access |
| --- | --- | --- |
| `/balatalent/app` | `exam` | `candidate` (Student) |
| `/balatalent/center-authoring` | `institution` | `center` (Test Center Admin, tenant-scoped) |
| `/balatalent/admin-authoring` | `admin` | `official` with `isSuperAdmin = true` |
| `/balatalent/verify` | `marketing`, `exam` | Anonymous (zero-PII public lookup) |

API prefixes gated in `server/surface.ts`: `/api/balatalent/`, `/api/center/balatalent/`, `/api/admin/balatalent/`.

## 4. External Integrations & Degraded-Mode Matrix (ADR-004)

| Capability | Current Mode | Behavior Without Credentials / Infra |
| --- | --- | --- |
| AI Career Mentor (`server/balatalent/aiClient.ts`) | Live Gemini via egress proxy | Strict HTTP `503` (`AI_UNAVAILABLE`); honest UI banner; zero synthetic replies. |
| Coding Practice Execution (`server/balatalent/codingService.ts`) | Queued persistence | Persists submissions as `pending_sandbox_provisioning` until isolated sandbox host is provisioned. |
| External Job Connectors (`server/balatalent/jobsBoardService.ts`) | Disabled by policy | Internal postings only (`external_connectors_disabled_by_policy`); Jooble/Adzuna/Greenhouse/Lever/Ashby disabled. |

## 5. Post-Deploy Read-Only Smoke Checklist

1. Verify `GET /api/balatalent/me/analytics/summary` returns `401` when unauthenticated and `200` for an authenticated `candidate`.
2. Verify `GET /api/center/balatalent/analytics/overview` returns tenant-scoped zero-PII aggregates for `center` and denies cross-surface access.
3. Verify `GET /api/admin/balatalent/analytics/overview` requires `official` + `super_admin` on the `admin` surface.
4. Verify `/balatalent/verify` displays only zero-PII credential details for active `adult_18_plus` public tokens and rejects revoked/private/minor codes cleanly.
5. Verify minors (`minor_under_18`) and unverified learners (`unknown`) see the ADR-002 lock notice on Jobs, Public Credential Share Links, and Job Applications Analytics while keeping Learning, Coding, Assessments, AI Mentor, and private Portfolio unlocked.

## 6. Rollback Guidance

- BalaTalent routes and UI components are additive behind `/balatalent/*` and `/api/*/balatalent/*`.
- Roll back application code by reverting the BalaTalent commits/files; existing Eltnoy modules remain unaffected.
- Do **not** run destructive `DROP TABLE` statements in production without an approved backup and DBA sign-off.
