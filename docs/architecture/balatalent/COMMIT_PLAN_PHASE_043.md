# BalaTalent.ai — Phase 043 Scoped Git Commit Plan (Read-Only)

- **Date**: 2026-12-28
- **Repository**: `/Users/rahuldhakad/Documents/ChatGPT/ethnoy`
- **Branch / HEAD**: `vps-deploy` @ `c68a1752c769cd8458fca55eb7120f869764a7a5`
- **Status Snapshot**: `66` entries from `git status --short` (no files staged or committed by this phase).

## Recommended BalaTalent Commit Sequence (Run Only After Reviewing `git diff`)

### Commit 1 — Database Schema, Least-Privilege Grants & Migration Order
- `server/balatalentFoundationMigration.sql`
- `server/balatalentLearningMigration.sql`
- `server/balatalentCodingMigration.sql`
- `server/balatalentMentorMigration.sql`
- `server/balatalentJobsBoardMigration.sql`
- `server/balatalentAssessmentBridgeMigration.sql`
- `server/balatalentPortfolioMigration.sql`
- `server/balatalentNotificationsMigration.sql`
- `server/balatalentNotificationPrefsMigration.sql`
- `server/balatalentNotificationBroadcastsMigration.sql`
- `server/migrate.ts` *(verify only BalaTalent lines are staged if unrelated changes exist)*
- `server/databaseGrantsMigration.sql` *(verify only BalaTalent grant rows are staged if unrelated changes exist)*

Suggested message: `feat(balatalent): add 10 least-privilege migrations and grants`

### Commit 2 — Backend Modular Monolith, Surface Gates & Unit Tests
- `server/balatalent/`
- `server/audit.ts` *(stage BalaTalent contracts only if mixed)*
- `server/index.ts` *(stage BalaTalent router mount only if mixed)*
- `server/surface.ts` *(stage BalaTalent routes & SPA shell paths only if mixed)*

Suggested message: `feat(balatalent): add backend services, routes, surface gates, and 49 unit tests`

### Commit 3 — Frontend Workspace, Authoring Console & Broadcast Drafts UI
- `src/modules/balatalent/`
- `src/App.tsx` *(stage BalaTalent lazy routes only if mixed)*
- `src/utils/surfaceNavigation.ts` *(stage BalaTalent paths only if mixed)*

Suggested message: `feat(balatalent): add learner workspace, authoring console, notifications, and broadcast drafts UI`

### Commit 4 — Verification Harness, Scripts, Tooling & Architecture Docs
- `scripts/verify-balatalent-integration.py`
- `scripts/verify-balatalent-local.sh`
- `package.json` *(stage `test:balatalent` and `verify:balatalent` scripts)*
- `tsconfig.json` *(excludes `mcqcast-mobile-app` so root `tsc --noEmit` stays green)*
- `docs/architecture/balatalent/`

Suggested message: `chore(balatalent): add verification harness, ADRs, sign-off docs, and tooling fixes`

---

## Pre-Existing / Unrelated Items — Keep Out of BalaTalent Commits

Do **not** include these in BalaTalent commits (review, commit separately, or add to `.gitignore` in a dedicated PR):

- **School Mobile App**: `school-mobile-app/` (18 modified files + `eas.json`, `package-lock.json`, `src/components/*`, `src/screens/*`, `src/utils/`), plus build/cache dirs `school-mobile-app/.expo/` and `school-mobile-app/ios/`
- **MCQ Studio Recordings**: `server/mcqStudio.ts`, `server/mcqRecordings.ts`, `server/mcqRecordings.test.ts`, `server/mcqRecordingsMigration.sql`, `src/modules/mcqStudio/RecordingsWorkspace.tsx`, `src/modules/mcqStudio/types.ts`, `src/modules/mcqStudio/recordings/`
- **Shared ERP/LMS Portal**: `src/components/workspace/SharedErpLmsPortal.tsx`
- **Other Apps / Assets (Untracked)**: `mcqcast-mobile-app/`, `studysphere/`, `ngo-videos/`, `crowdfunding-mockup.jpeg`, `ethnoy-main (1).zip`

## Pre-Commit Safety Checks
1. Use `git add -p` for shared files (`server/migrate.ts`, `server/databaseGrantsMigration.sql`, `server/audit.ts`, `server/index.ts`, `server/surface.ts`, `src/App.tsx`, `src/utils/surfaceNavigation.ts`) so unrelated MCQ/mobile edits stay isolated.
2. Confirm no secrets or `.env` files are staged (`git diff --cached`).
3. Re-run `python3 scripts/verify-balatalent-integration.py && npm run lint && npm run test:balatalent && npm run build` if anything is edited before pushing.
