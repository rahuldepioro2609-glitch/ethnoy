# BalaTalent.ai — VPS Deployment Checklist (Phase 060)

- **Branch / Remote:** `vps-deploy` synced with `origin/vps-deploy` (through `4ed6c53` — Phases 051–059 included)
- **Scope:** Strictly BalaTalent AI (`src/modules/balatalent/`, `server/balatalent/`, `server/balatalent*.sql`, `docs/architecture/balatalent/`). Zero MCQ or `school-mobile-app/` changes included in BalaTalent commits.

## 1. Verified Pre-Deploy Inventory
- **Migrations (`server/migrate.ts`):** `12` `balatalent*.sql` files wired in order before `databaseGrantsMigration.sql` (`48` total entries in `MIGRATION_FILES`, `0` missing files).
- **Database Grants (`server/databaseGrantsMigration.sql`):** `26` `balatalent_*` tables with least-privilege `SELECT, INSERT` + column-level `UPDATE` and **zero `DELETE` grants** (ADR-003).
- **UI Components (`src/modules/balatalent/*.tsx`):** `19` TSX components (including `ResumeInterviewPanel.tsx`, `PlacementDrivesPanel.tsx`, `InstitutionDrivesPanel.tsx`).
- **Static Verification (`scripts/verify-balatalent-integration.py`):** **228/228 PASS (0 FAIL)** (`a11y`: 24, `adr004`: 6, `audit`: 14, `contracts`: 18, `database`: 82, `hygiene`: 21, `routing`: 44, `youth_safety`: 15, `zero_pii`: 4).
- **Docker Runtime Safety (`Dockerfile`):**
  - `dist/` and `server/` are copied directly into the runtime image.
  - Zero `src/` imports exist inside `server/balatalent/`.
  - Locked non-root users (`10001` API, `10002` `migrate`) are preserved.
- **ADR-004 Optional Keys (`docker-compose.yml`):** `GEMINI_API_KEY` and `GEMINI_AI_MENTOR_MODEL` default safely to empty string; AI Career Mentor degrades honestly instead of crashing startup when unset.

## 2. Local Pre-Deploy Check (Mac)
Run once on your Mac before triggering the VPS rollout:
```bash
cd /Users/rahuldhakad/Documents/ChatGPT/ethnoy
npm run lint && npm run test:balatalent && npm run build
python3 scripts/verify-balatalent-integration.py
```

## 3. VPS Deployment Steps
On the VPS (never commit `.env.production` to Git):
```bash
# 1. Ensure strict permissions on the production env file (0600 or 0640)
chmod 600 /absolute/path/to/.env.production

# 2. Pull the latest synced vps-deploy branch
git fetch origin vps-deploy
git checkout vps-deploy
git pull --ff-only origin vps-deploy

# 3. Preflight (dry-run first, then full sequence)
scripts/eltnoy-deploy.sh --deployment-env-file /absolute/path/to/.env.production preflight --dry-run
scripts/eltnoy-deploy.sh --deployment-env-file /absolute/path/to/.env.production build
scripts/eltnoy-deploy.sh --deployment-env-file /absolute/path/to/.env.production start-postgres
scripts/eltnoy-deploy.sh --deployment-env-file /absolute/path/to/.env.production migrate
scripts/eltnoy-deploy.sh --deployment-env-file /absolute/path/to/.env.production start
scripts/eltnoy-deploy.sh --deployment-env-file /absolute/path/to/.env.production status
```

## 4. Post-Deploy Smoke Checks
1. **Health & Routing:** Confirm API responds healthy and Nginx proxies `/balatalent*`, `/api/balatalent/*`, and `/api/center/balatalent/*` cleanly.
2. **Learner Workspace (`/balatalent/app`):** Sign in as a `candidate` account; verify Learning Paths, Coding Practice, Skill Assessments, Portfolio, Resume & Interviews (ADR-004 non-AI notice visible), and JSON export download (`X-Content-Type-Options: nosniff`).
3. **Youth-Safety Gate (ADR-002):** Confirm `unknown` / `minor_under_18` profiles cannot access `/api/balatalent/jobs` or `/api/balatalent/drives` and remain locked to `private`.
4. **Institution Console (`/center`):** Confirm `Drives & Slots` tab loads for institution accounts, creates a draft drive, publishes it, and adds an open slot.
5. **Booking & Notifications:** Book and cancel a test slot as an opted-in 18+ learner; verify both learner and institution receive zero-PII notifications in `NotificationsBell`.

## 5. Deferred External Integrations (Optional Later Phases)
- Live Gemini credentials (`GEMINI_API_KEY`) for AI Career Mentor responses.
- Dedicated sandboxed container host for isolated coding-challenge execution.
- External job board connectors (Jooble, Adzuna, Greenhouse, Lever, Ashby) — currently disabled by policy.
