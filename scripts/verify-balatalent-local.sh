#!/usr/bin/env bash
# BalaTalent.ai — Non-Destructive Local Runtime Verification Pack
#
# Runs:
#   1. Static integration, security, grants & accessibility harness (Python 3)
#   2. TypeScript type-check (npm run lint -> tsc --noEmit)
#   3. BalaTalent unit test suites (node --import tsx --test server/balatalent/*.test.ts)
#   4. Frontend production bundle check (npm run build -> vite build)
#   5. Optional disposable PostgreSQL grants check (only when --with-grants-db <dir> is passed)
#
# Never runs git mutations, never touches .env / production DB, and never deploys.
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
repo_root=$(cd -- "$script_dir/.." && pwd -P)
grants_scratch=''

while [ "$#" -gt 0 ]; do
  case "$1" in
    --with-grants-db)
      if [ "$#" -lt 2 ]; then
        printf 'ERROR: --with-grants-db requires an absolute scratch directory path.\n' >&2
        exit 2
      fi
      grants_scratch=$2
      shift 2
      ;;
    --help|-h)
      printf 'Usage: scripts/verify-balatalent-local.sh [--with-grants-db /absolute/scratch/dir]\n'
      exit 0
      ;;
    *)
      printf 'ERROR: Unknown option: %s\n' "$1" >&2
      exit 2
      ;;
  esac
done

cd -- "$repo_root"

printf '\n=== [1/4] Static Integration, Grants & Accessibility Harness ===\n'
python3 scripts/verify-balatalent-integration.py

printf '\n=== [2/4] TypeScript Type-Check (npm run lint) ===\n'
npm run lint

printf '\n=== [3/4] BalaTalent Unit Tests (npm run test:balatalent) ===\n'
npm run test:balatalent

printf '\n=== [4/4] Production Build Check (npm run build) ===\n'
npm run build

if [ -n "$grants_scratch" ]; then
  printf '\n=== [Optional] Disposable PostgreSQL Grants Integration Test ===\n'
  bash scripts/run-disposable-grants-tests.sh --scratch-dir "$grants_scratch"
else
  printf '\n[Optional] Skipped disposable PostgreSQL grants test (pass --with-grants-db /absolute/scratch/dir to enable).\n'
fi

printf '\nBalaTalent local verification pack completed successfully.\n'
