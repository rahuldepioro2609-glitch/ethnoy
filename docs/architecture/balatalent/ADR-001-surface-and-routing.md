# ADR-001: Surface Placement, Routing & Packaging Boundaries

- **Status**: Proposed (Default unless overridden by owner before Phase 003)
- **Date**: 2026-12-27
- **Context**: Eltnoy enforces strict 4-surface host isolation in `server/surface.ts` (`marketing`, `exam`, `institution`, and WireGuard-only `admin`) across two Express listeners (`api_public:4000`, `api_admin:4001`). Every API route must be listed in `ROUTE_POLICY` and every frontend path in `SPA_SHELL_PATHS`, or `surfaceGate` fails closed with HTTP 404. State-changing requests require an exact same-surface `Origin` header (no CORS).

## Decision

1. **Default Surface Placement (Existing Surfaces under `/balatalent/*`)**:
   - **Marketing surface**: `/balatalent` landing page, public career explorer, and opt-in public adult portfolios (`/balatalent/u/:handle`).
   - **Exam / Candidate surface**: `/balatalent/app/*` and `/api/balatalent/*` — learning paths, coding workspace, resume/portfolio builder, AI career mentor, and age-gated job/internship applications.
   - **Institution surface**: `/balatalent/placement/*` and `/api/institution/balatalent/*` — placement cell drives, employer coordination, and cohort readiness, bridging `institute_erp_lms_records` and `institute_interviews`.
   - **Admin surface**: `/balatalent/admin/*` and `/api/admin/balatalent/*` — youth-safety oversight, connector health, AI quota controls, and audit inspection.
   - *Subdomain Upgrade Path*: Because all BalaTalent UI and API code is isolated under `src/modules/balatalent/` and `server/balatalent/`, moving to a dedicated fifth surface later requires only adding a new surface entry in `server/surface.ts`, Nginx vhost config, and cookie-domain alignment—without rewriting feature logic.

2. **Code & Packaging Boundaries**:
   - Frontend code lives strictly under `src/modules/balatalent/` and is lazy-loaded from `src/App.tsx`.
   - Backend routers, services, and validators live strictly under `server/balatalent/` and are mounted from `server/index.ts`.
   - Any shared TypeScript module under `src/` imported by `server/balatalent/` **must** be explicitly added to the `Dockerfile` `COPY` manifest in the same phase.

3. **Fail-Closed Registration Gate**:
   - Every new BalaTalent API route must be registered in `server/surface.ts` (`ROUTE_POLICY`) with explicit allowed surfaces, methods, and auth requirements.
   - Every new SPA route must be registered in `SPA_SHELL_PATHS`.
   - No wildcard bypasses or relaxed CORS headers are permitted.

## Consequences
- Zero DNS, TLS certificate, or cross-subdomain cookie changes are needed to start Phase 003.
- Existing Eltnoy surfaces and routes remain untouched and protected by `surfaceGate`.
