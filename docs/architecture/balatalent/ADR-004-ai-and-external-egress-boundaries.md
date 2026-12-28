# ADR-004: AI Reliability, External Egress & Execution Sandbox Boundaries

- **Status**: Proposed
- **Date**: 2026-12-27
- **Context**: Production outbound traffic passes through `deploy/nginx/resend-egress.conf`, which allowlists only 6 SNI hosts (`api.resend.com`, `api.razorpay.com`, `challenges.cloudflare.com`, `www.google.com`, `generativelanguage.googleapis.com`, `api.openai.com`) and fails closed for all other destinations. Existing `server/ngoAiMentor.ts` falls back to canned structured text when Gemini is unreachable. The production VPS (2 vCPU / 3.8 GB RAM) already hosts Postgres, two APIs, Nginx, egress proxy, and MediaMTX.

## Decision

1. **Strict No-Fake-AI Contract**:
   - BalaTalent will implement a dedicated client (`server/balatalent/aiClient.ts`) calling `generativelanguage.googleapis.com` via Eltnoy's `egressTransport.ts` using `GEMINI_API_KEY`.
   - Unlike `server/ngoAiMentor.ts`, `aiClient.ts` **must never** return synthetic or hardcoded fallback text disguised as AI output. When `GEMINI_API_KEY` is missing, quota is exhausted, or upstream Gemini fails, the API returns an explicit structured `503 Service Unavailable` (`{ code: 'AI_UNAVAILABLE', retryable: true }`), and the UI renders an honest degraded-state banner.
   - Per-user and per-institution rate/token budgets are enforced and recorded before every upstream call.

2. **External Job-Connector Egress Governance**:
   - External job connectors (Jooble, Adzuna, Greenhouse, Lever, Ashby) are disabled by default behind explicit feature flags and require valid credentials/board slugs.
   - Adding any connector hostname to `deploy/nginx/resend-egress.conf` requires a dedicated phase review and explicit owner approval.
   - All job ingestion runs asynchronously with source attribution, deduplication, expiry timestamps, and zero fabrication of listings when a connector is unconfigured.

3. **Isolated Execution Sandbox & Cloud IDE Requirement**:
   - Untrusted user code execution (Judge0 or equivalent) and ephemeral Cloud IDE containers **must never** run on the 2 vCPU / 3.8 GB production API VPS.
   - Both capabilities require a separately provisioned, network-isolated sandbox host (cgroups/seccomp/no-egress, strict CPU/memory/wall-clock caps) connected over an authenticated internal channel before their respective phases can be marked live-verified.

## Consequences
- Eliminates silent fake-AI outputs and unapproved egress expansion.
- Protects the production Eltnoy API and PostgreSQL database from OOM/CPU starvation and container-escape risks.
